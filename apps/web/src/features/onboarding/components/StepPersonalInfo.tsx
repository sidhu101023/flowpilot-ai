import { useRef, useState, type ChangeEvent } from 'react';
import { Globe, ImagePlus, Trash2, User } from 'lucide-react';
import { FormInput } from '@/components/forms/FormInput';
import { COUNTRY_OPTIONS, getTimezoneOptionsWithDetected } from '@/constants/geoOptions';
import type { OnboardingData } from '@/types/onboarding';

interface StepPersonalInfoProps {
  data: OnboardingData;
  onChange: (patch: Partial<OnboardingData>) => void;
  fieldErrors: {
    fullName?: string | null;
    country?: string | null;
    timezone?: string | null;
  };
  onClearError: (field: 'fullName' | 'country' | 'timezone') => void;
}

export function StepPersonalInfo({
  data,
  onChange,
  fieldErrors,
  onClearError,
}: StepPersonalInfoProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const timezoneOptions = getTimezoneOptionsWithDetected(data.timezone);

  const initials = data.fullName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  const handleFileSelect = (event: ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setUploadError('Please select a valid image file (PNG, JPG, or WebP).');
      return;
    }

    if (file.size > 1.5 * 1024 * 1024) {
      setUploadError('Please choose an image smaller than 1.5 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChange({ avatarDataUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-6">
      {/* Optional Profile Picture */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          {data.avatarDataUrl ? (
            <img
              src={data.avatarDataUrl}
              alt="Profile preview"
              className="h-14 w-14 rounded-full border border-slate-200 object-cover"
            />
          ) : (
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-navy-900 text-base font-semibold text-white">
              {initials || <User className="h-6 w-6" />}
            </div>
          )}
          <div>
            <p className="text-sm font-medium text-slate-900">
              Profile picture <span className="text-xs font-normal text-slate-500">(optional)</span>
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              PNG, JPG, or WebP up to 1.5 MB. Stored locally for Phase 1 preview.
            </p>
            {uploadError && (
              <p className="mt-1 text-xs font-medium text-rose-600">{uploadError}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileSelect}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-subtle transition-colors hover:bg-slate-50"
          >
            <ImagePlus className="h-3.5 w-3.5" />
            {data.avatarDataUrl ? 'Change' : 'Upload'}
          </button>
          {data.avatarDataUrl && (
            <button
              type="button"
              onClick={() => {
                onChange({ avatarDataUrl: '' });
                if (fileInputRef.current) fileInputRef.current.value = '';
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50"
              aria-label="Remove profile picture"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove
            </button>
          )}
        </div>
      </div>

      <FormInput
        label="Full name"
        name="fullName"
        required
        placeholder="Enter your full name"
        value={data.fullName}
        error={fieldErrors.fullName}
        leftIcon={<User className="h-4 w-4" />}
        onChange={(e) => {
          onChange({ fullName: e.target.value });
          onClearError('fullName');
        }}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label
            htmlFor="onboarding-country"
            className="block text-sm font-medium text-slate-700"
          >
            Country <span className="text-rose-500">*</span>
          </label>
          <div className="relative">
            <Globe className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
            <select
              id="onboarding-country"
              value={data.country}
              onChange={(e) => {
                onChange({ country: e.target.value });
                onClearError('country');
              }}
              className={[
                'h-10 w-full rounded-xl border bg-white pl-10 pr-3 text-sm text-slate-900 focus:outline-none',
                fieldErrors.country
                  ? 'border-rose-300 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/15'
                  : 'border-slate-200 hover:border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15',
              ].join(' ')}
            >
              <option value="">Select your country</option>
              {COUNTRY_OPTIONS.map((country) => (
                <option key={country} value={country}>
                  {country}
                </option>
              ))}
            </select>
          </div>
          {fieldErrors.country && (
            <p className="text-xs font-medium text-rose-600">{fieldErrors.country}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="onboarding-timezone"
            className="block text-sm font-medium text-slate-700"
          >
            Time zone <span className="text-rose-500">*</span>
          </label>
          <select
            id="onboarding-timezone"
            value={data.timezone}
            onChange={(e) => {
              onChange({ timezone: e.target.value });
              onClearError('timezone');
            }}
            className={[
              'h-10 w-full rounded-xl border bg-white px-3.5 text-sm text-slate-900 focus:outline-none',
              fieldErrors.timezone
                ? 'border-rose-300 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/15'
                : 'border-slate-200 hover:border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15',
            ].join(' ')}
          >
            <option value="">Select time zone</option>
            {timezoneOptions.map((tz) => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
          </select>
          {fieldErrors.timezone ? (
            <p className="text-xs font-medium text-rose-600">{fieldErrors.timezone}</p>
          ) : (
            <p className="text-xs text-slate-500">Auto-detected from your browser</p>
          )}
        </div>
      </div>
    </div>
  );
}
