import { useCallback } from 'react';

import type { Parameter } from '@flowcode/types';

import { FilePicker } from '../canvas/FilePicker';

// ============================================================
//  Props
// ============================================================

interface ParameterFieldProps {
  parameter: Parameter;
  onChange: (value: unknown) => void;
}

// ============================================================
//  Sub-components for each parameter type
// ============================================================

interface FieldProps {
  parameter: Parameter;
  onChange: (value: unknown) => void;
}

const StringField = ({ parameter, onChange }: FieldProps) => {
  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      onChange(e.target.value);
    },
    [onChange],
  );

  return (
    <input
      id={`param-${parameter.name}`}
      name={parameter.name}
      type="text"
      value={typeof parameter.value === 'string' ? parameter.value : ''}
      onChange={handleChange}
      placeholder={parameter.description}
      className="w-full rounded-md border border-default bg-surface px-2 py-1 text-xs text-primary placeholder:text-tertiary focus:border-accent-primary focus:outline-none"
    />
  );
};

const NumberField = ({ parameter, onChange }: FieldProps) => {
  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const val = e.target.value;
      onChange(val === '' ? '' : Number(val));
    },
    [onChange],
  );

  return (
    <input
      id={`param-${parameter.name}`}
      name={parameter.name}
      type="number"
      value={typeof parameter.value === 'number' ? String(parameter.value) : ''}
      onChange={handleChange}
      placeholder={parameter.description}
      step="any"
      className="w-full rounded-md border border-default bg-surface px-2 py-1 text-xs text-primary placeholder:text-tertiary focus:border-accent-primary focus:outline-none"
    />
  );
};

const BooleanField = ({ parameter, onChange }: FieldProps) => {
  const checked = parameter.value === true;

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      onChange(e.target.checked);
    },
    [onChange],
  );

  return (
    <label className="flex cursor-pointer items-center gap-2">
      <div className="relative">
        <input
          id={`param-${parameter.name}`}
          name={parameter.name}
          type="checkbox"
          checked={checked}
          onChange={handleChange}
          className="peer sr-only"
        />
        <div className="h-5 w-9 rounded-full bg-gray-300 transition-colors peer-checked:bg-blue-500" />
        <div className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform peer-checked:translate-x-4" />
      </div>
      <span className="text-xs text-secondary">{checked ? 'True' : 'False'}</span>
    </label>
  );
};

const SelectField = ({ parameter, onChange }: FieldProps) => {
  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLSelectElement>) => {
      onChange(e.target.value);
    },
    [onChange],
  );

  const options = parameter.options ?? [];

  return (
    <select
      id={`param-${parameter.name}`}
      name={parameter.name}
      value={typeof parameter.value === 'string' ? parameter.value : ''}
      onChange={handleChange}
      className="w-full rounded-md border border-default bg-surface px-2 py-1 text-xs text-primary focus:border-accent-primary focus:outline-none"
    >
      <option value="">— Select —</option>
      {options.map((opt) => (
        <option key={opt} value={opt}>
          {opt}
        </option>
      ))}
    </select>
  );
};

const CodeField = ({ parameter, onChange }: FieldProps) => {
  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      onChange(e.target.value);
    },
    [onChange],
  );

  return (
    <textarea
      id={`param-${parameter.name}`}
      name={parameter.name}
      value={typeof parameter.value === 'string' ? parameter.value : ''}
      onChange={handleChange}
      placeholder={parameter.description}
      rows={6}
      className="w-full resize-y rounded-md border border-default bg-gray-50 px-2 py-1 font-mono text-xs text-primary placeholder:text-tertiary focus:border-accent-primary focus:outline-none"
    />
  );
};

// ============================================================
//  ParameterField — dispatches to the correct sub-field
// ============================================================

export const ParameterField = ({ parameter, onChange }: ParameterFieldProps) => {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs font-medium text-primary">
        {parameter.name}
        {parameter.required && <span className="ml-0.5 text-red-400">*</span>}
      </label>

      {parameter.type === 'string' && <StringField parameter={parameter} onChange={onChange} />}
      {parameter.type === 'number' && <NumberField parameter={parameter} onChange={onChange} />}
      {parameter.type === 'boolean' && <BooleanField parameter={parameter} onChange={onChange} />}
      {parameter.type === 'select' && <SelectField parameter={parameter} onChange={onChange} />}
      {parameter.type === 'code' && <CodeField parameter={parameter} onChange={onChange} />}
      {parameter.type === 'file_picker' && <FilePicker parameter={parameter} onChange={onChange} />}

      {parameter.description && <p className="text-xs text-tertiary">{parameter.description}</p>}
    </div>
  );
};
