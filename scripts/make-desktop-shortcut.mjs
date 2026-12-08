import { execSync } from 'child_process';
import path from 'path';

const script = `
Set oWS = WScript.CreateObject("WScript.Shell")
sLinkFile = "C:\\Users\\HP\\Desktop\\Master Cloud.lnk"
Set oLink = oWS.CreateShortcut(sLinkFile)
oLink.TargetPath = "C:\\Users\\HP\\AppData\\Local\\Programs\\Master Cloud\\Master Cloud.exe"
oLink.WorkingDirectory = "C:\\Users\\HP\\AppData\\Local\\Programs\\Master Cloud"
oLink.IconLocation = "C:\\Users\\HP\\AppData\\Local\\Programs\\Master Cloud\\Master Cloud.exe,0"
oLink.Description = "Master Cloud Desktop"
oLink.Save
`;

import fs from 'fs';
fs.writeFileSync('scripts/create-shortcut.vbs', script);
execSync('cscript //nologo scripts/create-shortcut.vbs');
console.log('Shortcut created on Desktop!');
