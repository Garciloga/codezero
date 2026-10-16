# Garciloga · paquete visual aislado
Este paquete reproduce la vista previa Vercel `dpl_6upCPWmTSm2cbH3UaghAjaLuhJjD` publicada a partir del código visual del commit `d29f2fdb44a502379a06f62a7ab1636beae2d490`.
La vista previa está en `https://codezero-boh8tsevz-codezerov1.vercel.app/`, no sustituye el sitio de producción y no incluye backend, Auth ni Stripe.
## Uso controlado
1. Desde la raíz del repositorio en esta rama, ejecutar `cd deploy/visual-lab`.
2. Ejecutar `npm run stage:demo`; copia **solo** cinco archivos de `../../public` al subdirectorio `public` ignorado por git.
3. Instalar dependencias y ejecutar `npm run build` para validar la envoltura Next.js.
4. Para Vercel, usar exclusivamente un preview con este subdirectorio como fuente. No desplegar este paquete a `codezero-nine.vercel.app` sin autorización separada.
La política CSP prohíbe conexiones y formularios externos. Todos los datos son ficticios.
Los controles de QA del SaaS comercial siguen pendientes de ejecución independiente.
