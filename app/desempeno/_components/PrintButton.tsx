"use client";
import { Button } from "../../ui";

/** Exporta a PDF con el diálogo de impresión del navegador (hoja de estilos @media print del módulo). */
export function PrintButton({ label }: { label: string }) {
  return <Button variant="secondary" size="sm" onClick={() => window.print()}>{label}</Button>;
}
