import {createRoot} from 'react-dom/client';
import OperationsPanel from '../../app/talent/operaciones/panel';
createRoot(document.getElementById('root')!).render(<OperationsPanel organizationId="00000000-0000-4000-8000-000000000001" localeOverride={new URLSearchParams(location.search).get('lang')??'es'}/>);
