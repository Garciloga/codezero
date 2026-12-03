'use client';
/*
 * FileDrop · rediseño fase 1. Drag or tap to upload; accepted types and the size limit are always visible
 * (10 MB for employees, 50 MB for team leaders and admins in the document archive). Shows progress per file.
 * The component only selects and validates files: uploading stays in each module, unchanged.
 * Form mode (phase 3): with `name`, a real <input type="file"> carries the chosen files, so a plain
 * multipart <form> posts exactly what a native file field would, and `isRequired` keeps native validation.
 */
import { useRef, useState, type ReactNode } from 'react';
import { DropZone, FileTrigger, Button as AriaButton, Text } from 'react-aria-components';
import { useLanguage } from '../components/localization/provider';
import { IconAlert, IconClose, IconUpload } from './icons';

export type DroppedFile = { id: string; file: File };
export type FileStatus = { id: string; name: string; progress?: number; error?: string };

export function FileDrop({ label, accept, maxBytes, multiple, onFiles, files, onRemove, hint, className, name, isRequired, isDisabled, capture }: {
  label: ReactNode;
  /** MIME types or extensions, e.g. ['application/pdf', 'image/png']. */
  accept?: string[];
  maxBytes: number;
  multiple?: boolean;
  onFiles?: (files: File[]) => void;
  /** Form field name: posts the chosen files with the surrounding form. */
  name?: string;
  isRequired?: boolean;
  isDisabled?: boolean;
  /** Opens the camera on phones that support it. */
  capture?: 'user' | 'environment';
  /** Files already chosen, with their upload progress (0–100) or error. */
  files?: FileStatus[];
  onRemove?: (id: string) => void;
  hint?: ReactNode;
  className?: string;
}) {
  const { t } = useLanguage();
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<FileStatus[]>([]);
  const field = useRef<HTMLInputElement>(null);
  const limit = `${Math.round(maxBytes / 1024 / 1024)} MB`;
  const take = (list: File[]) => {
    const tooBig = list.filter(file => file.size > maxBytes);
    const wrong = accept?.length ? list.filter(file => !accept.some(type => type.startsWith('.') ? file.name.toLowerCase().endsWith(type) : file.type === type || (type.endsWith('/*') && file.type.startsWith(type.slice(0, -1))))) : [];
    const ok = list.filter(file => !tooBig.includes(file) && !wrong.includes(file));
    setError(tooBig.length ? `${t('El archivo supera el límite de')} ${limit}.` : wrong.length ? t('Ese tipo de archivo no se acepta aquí.') : null);
    if (!ok.length) return;
    const picked = multiple ? ok : ok.slice(0, 1);
    if (name && field.current && typeof DataTransfer !== 'undefined') {
      const transfer = new DataTransfer();
      picked.forEach(file => transfer.items.add(file));
      field.current.files = transfer.files;
      field.current.setCustomValidity('');
    }
    setChosen(picked.map((file, index) => ({ id: `${index}-${file.name}`, name: file.name })));
    onFiles?.(picked);
  };
  const clear = (id: string) => {
    if (onRemove) return onRemove(id);
    setChosen([]);
    if (field.current) field.current.value = '';
  };
  const shown = files ?? (name ? chosen : undefined);
  const family: Record<string, string> = { 'image/*': t('Imágenes'), 'audio/*': t('Audio'), 'video/*': t('Video') };
  const typesText = accept?.map(type => family[type] ?? type.replace(/^application\//, '').replace(/^image\//, '').replace(/^\./, '').toUpperCase()).join(', ');
  return <div className={['gui-field', className].filter(Boolean).join(' ')} data-invalid={error ? true : undefined}>
    <span className="gui-label">{label}</span>
    <DropZone className="gui-drop" onDrop={async event => {
      const items = event.items.filter(item => item.kind === 'file');
      take(await Promise.all(items.map(item => (item as { getFile: () => Promise<File> }).getFile())));
    }}>
      <span className="gui-drop-icon" aria-hidden="true"><IconUpload width={22} height={22} /></span>
      <FileTrigger acceptedFileTypes={accept} allowsMultiple={multiple} defaultCamera={capture} onSelect={list => list && take(Array.from(list))}>
        <AriaButton className="gui-drop-title" isDisabled={isDisabled}>{t('Arrastra o toca para subir')}</AriaButton>
      </FileTrigger>
      <Text slot="label" className="gui-hint">{typesText ? `${typesText} · ` : ''}{t('hasta')} {limit}</Text>
    </DropZone>
    {name && <input ref={field} className="gui-file-field" type="file" name={name} accept={accept?.join(',')} multiple={multiple} required={isRequired} disabled={isDisabled} tabIndex={-1} aria-hidden="true"
      onInvalid={event => { event.preventDefault(); setError(t('Elige un archivo para continuar.')); }} />}
    {error && <p className="gui-error" role="alert"><IconAlert />{error}</p>}
    {!error && hint && <p className="gui-hint">{hint}</p>}
    {shown && shown.length > 0 && <ul className="gui-files">{shown.map(file => {
      const ext = file.name.split('.').pop()?.slice(0, 4).toUpperCase() ?? '';
      return <li key={file.id} className="gui-file">
        <span className="gui-file-type" aria-hidden="true">{ext}</span>
        <div className="gui-file-body">
          <div className="gui-file-name"><span>{file.name}</span>{file.progress !== undefined && !file.error && <span className="gui-hint">{Math.round(file.progress)}%</span>}</div>
          {file.error ? <p className="gui-error"><IconAlert />{file.error}</p>
            : file.progress !== undefined && file.progress < 100 && <div className="gui-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(file.progress)} aria-label={file.name}><span style={{ width: `${file.progress}%` }} /></div>}
        </div>
        {(onRemove || (name && !files)) && <button type="button" className="gui-icon-btn" aria-label={`${t('Quitar')} ${file.name}`} onClick={() => clear(file.id)}><IconClose /></button>}
      </li>;
    })}</ul>}
  </div>;
}
