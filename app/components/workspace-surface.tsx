'use client';

import { createContext, useContext, type ReactNode } from 'react';

// The workspace owns navigation whenever a public editorial page is embedded
// inside an authenticated module. Public routes outside the workspace keep
// their normal marketing header and footer.
const WorkspaceSurfaceContext = createContext(false);

export function WorkspaceSurfaceProvider({ children }: { children: ReactNode }) {
  return <WorkspaceSurfaceContext.Provider value={true}>{children}</WorkspaceSurfaceContext.Provider>;
}

export function PublicSurface({
  children,
  header,
  footer,
}: {
  children: ReactNode;
  header: ReactNode;
  footer: ReactNode;
}) {
  const insideWorkspace = useContext(WorkspaceSurfaceContext);
  return (
    <div className={insideWorkspace ? 'public-site public-site--workspace' : 'public-site'}>
      {!insideWorkspace && header}
      {children}
      {!insideWorkspace && footer}
    </div>
  );
}
