'use client';
import { Button } from "../../ui";
export default function ExperienceError({reset}:{reset:()=>void}){
 return <main className="wrap"><h1>Garciloga · Prisma</h1><p role="alert">Experiencia no disponible / Experience unavailable</p><Button variant="secondary" onClick={reset}>Reintentar / Retry</Button></main>;
}
