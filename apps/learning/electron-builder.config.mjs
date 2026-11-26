/** Unsigned, self-contained Windows pilot; no official update/publishing endpoints. */
import { resolve } from 'node:path';
const app=resolve(import.meta.dirname,'../desktop');
const target=resolve(app,'.desktop-build/targets/win-x64');
export default {
 appId:'io.github.siykt.personal-learning', productName:'Personal Learning Agent',
 directories:{app,output:resolve(app,'.desktop-build/learning-windows')},
 extraMetadata:{name:'personal-learning-agent',productName:'Personal Learning Agent',dshDesktopAppId:'io.github.siykt.personal-learning',dshDesktopUpdateChannel:'nightly'},
 electronDist:resolve(target,'electron'),
 artifactName:'Personal-Learning-Agent-${version}-windows-${arch}.${ext}',
 asar:true,asarUnpack:['**/*.{node,dll,exe}','**/*.so*','**/spawn-helper','**/node_modules/@deepseek-ai/libreoffice-kit-win32-x64/**/*'],
 files:['lib/**/*','renderer/**/*','package.json',
  {from:resolve(target,'dsh'),to:'dsh',filter:['**/*']},
  {from:resolve(target,'dsh/node_modules'),to:'dsh/node_modules',filter:['**/*']}],
 extraResources:[{from:resolve(target,'runtime'),to:'runtime'},
  {from:resolve(app,'lib/learning'),to:'learning'},
  {from:resolve(app,'resources/icon-windows.png'),to:'icon.png'},
  {from:resolve(app,'resources/tray-windows.ico'),to:'tray.ico'}],
 win:{target:[{target:'portable',arch:['x64']}],signAndEditExecutable:false,icon:resolve(app,'resources/icon-windows.png')},
 portable:{requestExecutionLevel:'user'},forceCodeSigning:false,npmRebuild:false,publish:null,
};
