"""Parser converting AWS Textract Block graphs into structured text, key-values, and tables."""

from __future__ import annotations

from typing import Any

from app.tools.documents.schemas import (
    DocumentExtractionMetadata,
    DocumentKeyValue,
    DocumentTable,
)


def _collect_text_for_relationships(
    block: dict[str, Any],
    blocks_by_id: dict[str, dict[str, Any]],
    rel_type: str = "CHILD",
) -> str:
    """Extract concatenated WORD / SELECTION_ELEMENT text referenced by a block."""
    tokens: list[str] = []
    for rel in block.get("Relationships", []):
        if rel.get("Type") != rel_type:
            continue
        for child_id in rel.get("Ids", []):
            child = blocks_by_id.get(child_id)
            if not child:
                continue
            btype = child.get("BlockType")
            if btype == "WORD" and child.get("Text"):
                tokens.append(str(child["Text"]))
            elif btype == "SELECTION_ELEMENT":
                status = child.get("SelectionStatus")
                tokens.append("[X]" if status == "SELECTED" else "[ ]")
    return " ".join(tokens).strip()


def _parse_key_values(blocks_by_id: dict[str, dict[str, Any]]) -> list[DocumentKeyValue]:
    """Resolve KEY -> VALUE relationships across KEY_VALUE_SET blocks."""
    key_blocks: list[dict[str, Any]] = []
    value_blocks: dict[str, dict[str, Any]] = {}

    for block in blocks_by_id.values():
        if block.get("BlockType") != "KEY_VALUE_SET":
            continue
        entity_types = block.get("EntityTypes", [])
        if "KEY" in entity_types:
            key_blocks.append(block)
        elif "VALUE" in entity_types:
            value_blocks[str(block["Id"])] = block

    pairs: list[DocumentKeyValue] = []
    for key_block in key_blocks:
        key_text = _collect_text_for_relationships(key_block, blocks_by_id, "CHILD")
        value_text = ""
        for rel in key_block.get("Relationships", []):
            if rel.get("Type") == "VALUE":
                for val_id in rel.get("Ids", []):
                    val_block = value_blocks.get(str(val_id))
                    if val_block:
                        value_text = _collect_text_for_relationships(
                            val_block, blocks_by_id, "CHILD"
                        )
                        break

        if key_text:
            conf = key_block.get("Confidence")
            pairs.append(
                DocumentKeyValue(
                    key=key_text.rstrip(":"),
                    value=value_text,
                    confidence=round(float(conf), 2) if conf is not None else None,
                )
            )
    return pairs


def _parse_tables(blocks_by_id: dict[str, dict[str, Any]]) -> list[DocumentTable]:
    """Reconstruct 2D row/column grids from TABLE -> CELL blocks."""
    tables: list[DocumentTable] = []
    for block in blocks_by_id.values():
        if block.get("BlockType") != "TABLE":
            continue

        cells: list[dict[str, Any]] = []
        for rel in block.get("Relationships", []):
            if rel.get("Type") == "CHILD":
                for cell_id in rel.get("Ids", []):
                    cell = blocks_by_id.get(str(cell_id))
                    if cell and cell.get("BlockType") == "CELL":
                        cells.append(cell)

        if not cells:
            continue

        max_row = max(int(c.get("RowIndex", 1)) for c in cells)
        max_col = max(int(c.get("ColumnIndex", 1)) for c in cells)
        grid = [["" for _ in range(max_col)] for _ in range(max_row)]

        for cell in cells:
            r = max(0, int(cell.get("RowIndex", 1)) - 1)
            c = max(0, int(cell.get("ColumnIndex", 1)) - 1)
            grid[r][c] = _collect_text_for_relationships(cell, blocks_by_id, "CHILD")

        tables.append(DocumentTable(page=int(block.get("Page", 1)), rows=grid))
    return tables


def parse_textract_blocks(
    *,
    blocks: list[dict[str, Any]],
    file_extension: str,
    size_bytes: int,
) -> tuple[str, list[DocumentKeyValue], list[DocumentTable], DocumentExtractionMetadata]:
    """Parse raw Textract Blocks into plain text, key-value pairs, tables, and metadata."""
    blocks_by_id = {str(b["Id"]): b for b in blocks if "Id" in b}

    lines: list[str] = []
    confidences: list[float] = []
    pages: set[int] = set()

    for block in blocks:
        if "Page" in block:
            pages.add(int(block["Page"]))
        if block.get("BlockType") == "LINE" and block.get("Text"):
            lines.append(str(block["Text"]))
            if block.get("Confidence") is not None:
                confidences.append(float(block["Confidence"]))

    key_values = _parse_key_values(blocks_by_id)
    tables = _parse_tables(blocks_by_id)
    avg_conf = round(sum(confidences) / len(confidences), 2) if confidences else None

    metadata = DocumentExtractionMetadata(
        pageCount=max(1, len(pages)),
        lineCount=len(lines),
        keyValueCount=len(key_values),
        tableCount=len(tables),
        averageConfidence=avg_conf,
        fileExtension=file_extension,
        sizeBytes=size_bytes,
    )
    return "\n".join(lines), key_values, tables, metadata
