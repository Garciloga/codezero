'use client';
import {useEffect,useState} from 'react';

/** Hidden field with the browser's UTC offset so datetime-local inputs are stored at the right instant. */
export default function TzField(){
 const [tz,setTz]=useState('');
 useEffect(()=>setTz(String(new Date().getTimezoneOffset())),[]);
 return <input type="hidden" name="tz" value={tz} required/>;
}
