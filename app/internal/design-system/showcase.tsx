'use client';
/* Living reference of the Garciloga UI system (rediseño fase 1). Sample data is fictional. */
import { useEffect, useState } from 'react';
import { parseDate, parseTime } from '@internationalized/date';
import {
  Button, ButtonGroup, TextField, PasswordField, SearchField, TextArea, Select, ComboBox, MultiSelect, DatePicker, DateRangePicker, TimeField,
  Checkbox, RadioGroup, Switch, Segmented, FileDrop, GlassBar, ActionBar, SelectionBar, TabBar, type FileStatus,
  IconCheck, IconPlus, IconUpload, IconMail, IconSearch, IconCalendar, IconClock,
} from '../../ui';
import styles from './showcase.module.css';

const shifts = [
  { id: 'am', label: 'Matutino · 7 a. m.–3 p. m.' },
  { id: 'pm', label: 'Vespertino · 3 p. m.–11 p. m.' },
  { id: 'night', label: 'Nocturno · 11 p. m.–7 a. m.' },
  { id: 'off', label: 'Descanso' },
];
const people = [
  { id: 'marta', label: 'Marta García', description: 'Customer Success' },
  { id: 'mario', label: 'Mario Ruiz', description: 'Soporte T2' },
  { id: 'mariana', label: 'Mariana Soto', description: 'Onboarding' },
  { id: 'luis', label: 'Luis Ramos', description: 'Account Manager' },
  { id: 'ana', label: 'Ana Ejemplo', description: 'Key Account Manager' },
];
const absence = [{ id: 'vac', label: 'Vacaciones' }, { id: 'paid', label: 'Permiso con goce' }, { id: 'sick', label: 'Incapacidad' }];

export default function Showcase() {
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [email, setEmail] = useState('ana.ejemplo@');
  const [files, setFiles] = useState<FileStatus[]>([{ id: '1', name: 'contrato-ana.pdf', progress: 68 }]);
  const [selected, setSelected] = useState(3);
  useEffect(() => { if (!saved) return; const id = setTimeout(() => setSaved(false), 1500); return () => clearTimeout(id); }, [saved]);
  const save = () => { setSaving(true); setTimeout(() => { setSaving(false); setSaved(true); }, 1200); };
  const emailError = email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? 'Escribe un correo válido, como nombre@ejemplo.com' : undefined;

  return <div className={styles.page}>
    <GlassBar title="Sistema de diseño"><span className={styles.muted}>Fase 1 · botones, campos y barras</span></GlassBar>
    <main className={styles.main}>
      <p className={styles.lede}>Referencia viva de los componentes de Garciloga. Cada módulo usa estos mismos botones y campos; los datos son ficticios.</p>

      <section className={styles.section} aria-labelledby="ds-buttons">
        <h2 id="ds-buttons" className={styles.h2}>Botones</h2>
        <div className={styles.panel}>
          <p className={styles.cap}>Variantes</p>
          <ButtonGroup>
            <Button icon={<IconCheck />}>Guardar turno</Button>
            <Button variant="secondary">Cancelar</Button>
            <Button variant="soft" icon={<IconPlus />}>Agregar persona</Button>
            <Button variant="ghost" icon={<IconUpload />}>Exportar</Button>
            <Button variant="danger">Dar de baja</Button>
          </ButtonGroup>
          <div className={styles.dark}><Button variant="on-dark">Empezar gratis</Button><Button variant="on-dark-ghost">Conocer la suite</Button></div>
          <p className={styles.cap}>Estados</p>
          <ButtonGroup>
            <Button onClick={save} loading={saving} loadingText="Guardando…" success={saved} successText="Guardado">Guardar (pruébalo)</Button>
            <Button disabled>Deshabilitado</Button>
            <Button loading loadingText="Guardando…">Guardar</Button>
            <Button success successText="Guardado">Guardar</Button>
          </ButtonGroup>
          <p className={styles.cap}>Tamaños</p>
          <ButtonGroup><Button size="sm">Filtrar</Button><Button>Enviar solicitud</Button><Button size="lg">Crear cuenta gratis</Button></ButtonGroup>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="ds-text">
        <h2 id="ds-text" className={styles.h2}>Campos de texto</h2>
        <div className={`${styles.panel} ${styles.grid}`}>
          <TextField label="Correo de trabajo" type="email" placeholder="nombre@empresa.com" icon={<IconMail />} hint="Te enviaremos la invitación aquí." inputMode="email" autoComplete="email" />
          <TextField label="Correo con error" type="email" value={email} onChange={setEmail} icon={<IconMail />} error={emailError} hint="Escribe un correo completo." />
          <TextField label="ID de empleado" defaultValue="GAR-00418" isDisabled hint="Lo asigna tu administrador." />
          <TextField label="Monto del reembolso" mark="optional" prefix="$ MXN" placeholder="0.00" inputMode="decimal" hint="Teclado numérico en el celular." />
          <PasswordField label="Contraseña" mark="required" autoComplete="new-password" rules={[{ label: '10 caracteres', test: v => v.length >= 10 }, { label: 'un número', test: v => /\d/.test(v) }, { label: 'un símbolo', test: v => /[^\w\s]/.test(v) }]} />
          <SearchField label="Buscar" placeholder="Personas o documentos" shortcut="⌘K" hint="Con borrar al escribir." />
          <TextArea label="Motivo de la ausencia" maxLength={280} defaultValue="Cita médica programada desde la semana pasada; regreso a la 1:00 p. m." />
        </div>
      </section>

      <section className={styles.section} aria-labelledby="ds-lists">
        <h2 id="ds-lists" className={styles.h2}>Listas, fechas y archivos</h2>
        <div className={`${styles.panel} ${styles.grid}`}>
          <Select label="Turno" options={shifts} defaultValue="am" hint="Se abre desde abajo en el celular." />
          <ComboBox label="Asignar a" options={people} placeholder="Escribe un nombre" />
          <MultiSelect label="Personas del equipo" options={people} defaultValue={['luis', 'ana']} placeholder="Agregar persona" />
          <DatePicker label="Fecha de ingreso" defaultValue={parseDate('2026-12-01')} />
          <DateRangePicker label="Periodo de vacaciones" defaultValue={{ start: parseDate('2026-12-14'), end: parseDate('2026-12-18') }} hint="5 días hábiles · te quedan 7" />
          <TimeField label="Hora de regreso" defaultValue={parseTime('09:00')} />
          <FileDrop label="Documento firmado" accept={['application/pdf', 'image/jpeg', 'image/png']} maxBytes={10 * 1024 * 1024}
            onFiles={list => setFiles(current => [...current, ...list.map((file, i) => ({ id: `${Date.now()}-${i}`, name: file.name, progress: 0 }))])}
            files={files} onRemove={id => setFiles(current => current.filter(file => file.id !== id))} />
        </div>
      </section>

      <section className={styles.section} aria-labelledby="ds-choices">
        <h2 id="ds-choices" className={styles.h2}>Casillas, opciones e interruptores</h2>
        <div className={`${styles.panel} ${styles.grid}`}>
          <div><p className={styles.cap}>Casillas</p><Checkbox defaultSelected>Leí y acepto el documento</Checkbox><Checkbox isIndeterminate>Seleccionar todo el equipo</Checkbox><Checkbox>Enviar copia por correo</Checkbox></div>
          <RadioGroup label="Tipo de ausencia" options={absence} defaultValue="vac" />
          <div><p className={styles.cap}>Interruptores</p><Switch defaultSelected>Recordatorio de entrada</Switch><Switch defaultSelected>Notificaciones push</Switch><Switch>Modo compacto</Switch></div>
          <div><p className={styles.cap}>Selector segmentado</p><Segmented label="Periodo" options={[{ id: 'd', label: 'Día' }, { id: 'w', label: 'Semana' }, { id: 'm', label: 'Mes' }]} defaultValue="d" /></div>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="ds-bars">
        <h2 id="ds-bars" className={styles.h2}>Barras</h2>
        <div className={styles.panel}>
          <p className={styles.cap}>La barra superior de esta página es de vidrio claro: haz scroll para ver cómo se vuelve más densa.</p>
          <div className={styles.barStage}>
            <div className={styles.stripes} aria-hidden="true" />
            <SelectionBar inline count={selected} label={count => `${count} seleccionadas`}>
              <Button variant="on-dark" size="sm" onClick={() => setSelected(0)}>Aprobar</Button>
              <Button variant="on-dark-ghost" size="sm">Exportar</Button>
            </SelectionBar>
            {selected === 0 && <Button variant="secondary" size="sm" onClick={() => setSelected(3)}>Volver a seleccionar</Button>}
          </div>
          <div className={styles.phone}>
            <div className={styles.phoneContent} aria-hidden="true"><span /><span /><span /><span /></div>
            <ActionBar fixed={false}><Button size="lg">Enviar solicitud</Button></ActionBar>
            <TabBar label="Navegación de ejemplo" items={[
              { href: '/internal/design-system', label: 'Inicio', icon: <IconCheck />, current: true },
              { href: '/internal/design-system#ds-text', label: 'Asistencia', icon: <IconClock /> },
              { href: '/internal/design-system#ds-lists', label: 'Fechas', icon: <IconCalendar /> },
              { href: '/internal/design-system#ds-choices', label: 'Buscar', icon: <IconSearch />, badge: 1 },
            ]} />
          </div>
        </div>
      </section>
    </main>
  </div>;
}
