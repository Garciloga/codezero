"use client";
import LocalizedContent from "./localization/client";
import { Button } from "../ui";

export default function PrintDiploma() {
  return <LocalizedContent><Button onClick={() => window.print()}>Imprimir o guardar como PDF</Button></LocalizedContent>;
}

