import fs from 'node:fs';
import {createRequire} from 'node:module';
import ts from 'typescript';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {mobileNavigationLabels} from '../../lib/localization/mobile-experience.ts';

const require=createRequire(import.meta.url);
export function renderMobileTabs({pathname='/inicio',locale='es',...props}={}) {
 const exports={};
 const mock=id=>id==='next/link'?{default:({children,prefetch,...attrs})=>React.createElement('a',attrs,children)}
  :id==='next/navigation'?{usePathname:()=>pathname}
  :id==='./localization/provider'?{useLanguage:()=>({locale})}
  :id==='./line-icon'?{default:()=>React.createElement('svg',{'aria-hidden':'true'})}
  :id==='../../lib/localization/mobile-experience'?{mobileNavigationLabels}:require(id);
 const source=fs.readFileSync(new URL('../../app/components/mobile-tabs.tsx',import.meta.url),'utf8');
 new Function('require','exports',ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText)(mock,exports);
 return renderToStaticMarkup(React.createElement(exports.default,{orgId:null,roleTrainingActive:false,...props}));
}
