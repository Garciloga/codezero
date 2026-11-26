# Fuentes para los reportes PDF de asistencia

Noto Sans Regular proviene de `fonts-noto-core` de Debian. AttendanceCJK proviene de la variante SC de Noto Sans CJK Regular, familia incluida en `fonts-noto-cjk`. La licencia SIL OFL y los avisos de redistribución acompañan a ambas fuentes.

AttendanceCJK conserva los rangos U+3000–31FF, U+3400–4DBF, U+4E00–9FFF, U+AC00–D7AF, U+F900–FAFF y U+FF00–FFEF. El subconjunto se obtuvo con FontTools, usando `pyftsubset` con `--font-number=2` en la colección Regular de Debian. Brotli comprime el archivo del repositorio. PDFKit vuelve a generar un subconjunto para cada PDF.
