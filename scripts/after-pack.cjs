// Puts the icon and version details into PHYCE.exe without needing Wine or Windows.
const fs = require('fs');
const path = require('path');
exports.default = async (ctx) => {
  if (ctx.electronPlatformName !== 'win32') return;
  const ResEdit = await import('resedit');
  const exe = path.join(ctx.appOutDir, `${ctx.packager.appInfo.productFilename}.exe`);
  const nt = ResEdit.NtExecutable.from(fs.readFileSync(exe));
  const res = ResEdit.NtExecutableResource.from(nt);
  const icon = ResEdit.Data.IconFile.from(fs.readFileSync(path.join(__dirname, '..', 'build', 'icon.ico')));
  const group = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries)[0];
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, group.id, group.lang, icon.icons.map((i) => i.data));
  const vi = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0];
  const [a, b, c] = ctx.packager.appInfo.version.split('.').map(Number);
  vi.setFileVersion(a, b, c, 0, 1033); vi.setProductVersion(a, b, c, 0, 1033);
  vi.setStringValues({ lang: 1033, codepage: 1200 }, { ProductName: 'PHYCE', FileDescription: 'PHYCE', CompanyName: 'Marshall Adams', LegalCopyright: 'Marshall Adams', OriginalFilename: 'PHYCE.exe', InternalName: 'PHYCE' });
  vi.outputToResourceEntries(res.entries);
  res.outputResource(nt);
  fs.writeFileSync(exe, Buffer.from(nt.generate()));
};
