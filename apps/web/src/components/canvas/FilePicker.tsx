import { useCallback, useEffect } from 'react';

import type { Parameter } from '@flowcode/types';

import { useWorkspaceStore } from '../../stores/workspace-store';

// ============================================================
//  Helpers
// ============================================================

const formatBytes = (bytes: number): string => {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'] as const;
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** i;
  const unit = units[i] ?? 'B';
  return `${value.toFixed(i === 0 ? 0 : 1)} ${unit}`;
};

// ============================================================
//  Props
// ============================================================

interface FilePickerProps {
  parameter: Parameter;
  onChange: (value: unknown) => void;
}

// ============================================================
//  FilePicker Component
// ============================================================

export const FilePicker = ({ parameter, onChange }: FilePickerProps) => {
  const files = useWorkspaceStore((s) => s.files);
  const fetchFiles = useWorkspaceStore((s) => s.fetchFiles);

  // Ensure files are loaded
  useEffect(() => {
    if (files.length === 0) {
      void fetchFiles();
    }
  }, [files.length, fetchFiles]);

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLSelectElement>) => {
      onChange(e.target.value);
    },
    [onChange],
  );

  const currentValue = typeof parameter.value === 'string' ? parameter.value : '';

  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs font-medium text-primary" htmlFor={`param-${parameter.name}`}>
        {parameter.name}
        {parameter.required && <span className="ml-0.5 text-red-400">*</span>}
      </label>

      <select
        id={`param-${parameter.name}`}
        name={parameter.name}
        value={currentValue}
        onChange={handleChange}
        className="w-full rounded-md border border-default bg-surface px-2 py-1 text-xs text-primary focus:border-accent-primary focus:outline-none"
      >
        <option value="">— Select a file —</option>
        {files.map((file) => (
          <option key={file.id} value={file.filename}>
            {file.originalName} ({formatBytes(file.sizeBytes)})
          </option>
        ))}
      </select>

      {parameter.description && <p className="text-xs text-tertiary">{parameter.description}</p>}
    </div>
  );
};
