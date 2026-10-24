'use client';
import {useState} from 'react';
import dynamic from 'next/dynamic';
import type {LearningRouteMap} from '../../lib/learning-route-map';
import LocalizedContent from './localization/client';
const MapView=dynamic(()=>import('./learning-route-map'));
export default function LearningRouteMapDisclosure({map}:{map:LearningRouteMap}){
 const [open,setOpen]=useState(false);
 return <LocalizedContent><details className="published-course-map" onToggle={event=>setOpen(event.currentTarget.open)}><summary>Explorar mapa del curso</summary>{open&&<MapView map={map}/>}</details></LocalizedContent>;
}
