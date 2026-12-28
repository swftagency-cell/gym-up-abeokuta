'use strict'

;(()=>{
 const root=document.documentElement
 const small=matchMedia('(max-width:760px)')
 const title=document.querySelector('header .edgeTitle')
 const tabs=document.querySelector('header nav')
 let frame=0
 // Older shells and older native builds retain their own safe-area handling.
 window.syncGymChrome=()=>{
  if(window.gymUpVersion>=11 && getComputedStyle(root).getPropertyValue('--edge-ready').trim()==='1'){
   deviceSend('appearance',{theme:selectedMode(),dark:root.dataset.theme==='dark'})
  }
 }
 function paint(){
  frame=0
  const compact=small.matches&&scrollY>32
  root.classList.toggle('edgeCompact',compact)
  if(!small.matches)return
  const photo=document.querySelector('#hero .heroImg')
  if(!photo)return
  if(!mobileMotion()||state.options?.dataSaver||navigator.connection?.saveData){
   photo.style.removeProperty('--edge-zoom')
   photo.style.removeProperty('--drift')
   return
  }
  const {top,height}=photo.getBoundingClientRect()
  if(top>innerHeight||top+height<0)return
  const offset=(.5-(top+height/2)/innerHeight)*12
  photo.style.setProperty('--edge-zoom','1.045')
  photo.style.setProperty('--drift',Math.min(6,Math.max(-6,offset)).toFixed(1)+'px')
 }
 function schedule(){
  if(!frame)frame=requestAnimationFrame(paint)
 }
 window.updateGymHeader=(label,index)=>{
  title.textContent=label
  tabs.style.setProperty('--edge-index',String(Math.max(0,index)))
  tabs.classList.toggle('edgeSelected',index>=0)
  schedule()
 }
 window.addEventListener('scroll',schedule,{passive:true})
 window.addEventListener('resize',schedule)
 window.addEventListener('pageshow',schedule)
})()
