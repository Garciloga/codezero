'use client';
export default function ExperienceError({reset}:{reset:()=>void}){
 return <main className="wrap"><h1>Garciloga · Prisma</h1><p role="alert">Experiencia no disponible / Experience unavailable</p><button onClick={reset}>Reintentar / Retry</button></main>;
}
