import sharp from "sharp";

const versionId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const maxLogoBytes = 2 * 1024 * 1024;

/** The caller must first authorize access to the report for this organization. */
export async function loadAttendancePdfBrand(admin, organizationId) {
  const org = organizationId.toLowerCase();
  const {data,error} = await admin.from("organizations").select("name,logo_version").eq("id",org).maybeSingle();
  if (error || !data || typeof data.name !== "string") throw Error("ATTENDANCE_PDF_BRAND_UNAVAILABLE");
  if (!data.logo_version) return {organizationName:data.name};
  if (!versionId.test(data.logo_version)) throw Error("ATTENDANCE_PDF_BRAND_UNAVAILABLE");
  const logo = await admin.storage.from("company-brand").download(org+"/logo-"+data.logo_version+".webp");
  if (logo.error || !logo.data || logo.data.size < 1 || logo.data.size > maxLogoBytes)
    throw Error("ATTENDANCE_PDF_BRAND_UNAVAILABLE");
  try {
    const source = Buffer.from(await logo.data.arrayBuffer());
    const image = sharp(source,{limitInputPixels:512*512,failOn:"warning"});
    const metadata = await image.metadata();
    if (metadata.format !== "webp" || (metadata.pages ?? 1) !== 1) throw Error("INVALID_LOGO");
    return {organizationName:data.name,logo:await image.resize({width:192,height:192,fit:"inside",withoutEnlargement:true}).png().toBuffer()};
  } catch {
    throw Error("ATTENDANCE_PDF_BRAND_UNAVAILABLE");
  }
}
