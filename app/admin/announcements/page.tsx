import {redirect} from 'next/navigation';

// Retain the historical link, but use Garciloga's production-ready
// owner-protected global communications center instead of a second editor.
export default function LegacyAnnouncementRedirect(){
 redirect('/admin/communications');
}
