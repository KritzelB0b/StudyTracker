/* iPhone read-only iCal subscription controls; credentials stay only in this tab's memory. */
'use strict';
(()=>{
 const $=id=>document.getElementById(id);
 const card=$('stIphoneCalendarCard');
 if(!card)return;
 const status=$('iphoneCalendarStatus'), create=$('iphoneCalendarCreate');
 const revoke=$('iphoneCalendarRevoke'),copy=$('iphoneCalendarCopy');
 const linkBox=$('iphoneCalendarLinkBox'),linkInput=$('iphoneCalendarLink');
 let active=false, busy=false, shownUrl='', issuedAt='', loaded=false, generation=0;
 const connected=()=>!!cloudToken&&cloudActive&&!cloudConflict&&
   !document.body.classList.contains('st-auth-locked');
 const message=text=>{status.textContent=text};
 function paint(){
  const ready=connected()&&navigator.onLine;
  create.disabled=busy||!ready||!loaded;
  create.textContent=active?'Neuen Abolink erzeugen':'Abolink erstellen';
  revoke.disabled=busy||!ready||!active;
  revoke.classList.toggle('hidden',!active);
  copy.disabled=busy||!shownUrl;
  copy.classList.toggle('hidden',!shownUrl);
  linkBox.classList.toggle('hidden',!shownUrl);
  linkInput.value=shownUrl;
 }
 async function refresh(){
  if(!connected()){
   ++generation;active=false;loaded=false;shownUrl='';issuedAt='';paint();
   message(cloudConflict?'Cloud-Konflikt: Bitte zuerst die Synchronisierung klären.':
     'Melde dich an und warte, bis deine Cloud-Daten synchronisiert sind.');
   return;
  }
  if(!navigator.onLine){message('Offline: Aboverwaltung benötigt eine Verbindung.');paint();return}
  if(busy)return;
  const requestId=++generation;
  try{
   const data=await cloudRequest('/calendar/iphone');
   if(requestId!==generation||!connected())return;
   active=data.active===true;
   loaded=true;
   // Keep the link visible in this logged-in tab, but clear it if another device rotated it.
   if(!active||(issuedAt&&data.created_at!==issuedAt))shownUrl='';
   issuedAt=active?(data.created_at||''):'';
   paint();
   if(active)message('iPhone-Kalenderabo ist aktiv. Der Link wird aus Sicherheitsgründen nur beim Erstellen angezeigt. Falls du ihn nicht mehr hast, kannst du einen neuen erzeugen (der alte wird ungültig).');
   else message('Noch kein iPhone-Kalenderabo erstellt. Nur geplante Termine werden übertragen.');
  }catch(e){
   if(requestId!==generation)return;
   loaded=false;paint();
   message('Kalenderstatus konnte nicht geladen werden: '+String(e.message||'Verbindungsfehler'));
  }
 }
 create.addEventListener('click',async()=>{
  if(!connected()||!loaded||busy||!navigator.onLine)return;
  if(active&&!confirm('Einen neuen Kalenderlink erstellen? Dein bisheriges iPhone-Abonnement verliert sofort den Zugriff und muss mit dem neuen Link hinzugefügt werden.'))return;
  busy=true;const requestId=++generation;paint();
  try{
   const result=await cloudRequest('/calendar/iphone','POST');
   if(requestId!==generation||!connected())return;
   if(!result?.url||!String(result.url).startsWith(API+'/calendar/iphone/feed/'))
    throw Error('Ungültiger Abonnementlink vom Server.');
   shownUrl=result.url;issuedAt=result.created_at||'';active=true;loaded=true;paint();
   message('Privater Kalenderlink erstellt. Kopiere ihn und füge ihn einmalig als Kalenderabonnement auf deinem iPhone hinzu.');
  }catch(e){if(requestId===generation){shownUrl='';paint();message('Kalenderlink konnte nicht bestätigt werden: '+String(e.message||'Verbindungsfehler')+'. Bitte den Status neu laden, bevor du den bisherigen Link weiterverwendest.')}}
  finally{busy=false;paint()}
 });
 revoke.addEventListener('click',async()=>{
  if(!connected()||!loaded||!active||busy||!navigator.onLine)return;
  if(!confirm('iPhone-Kalenderabo widerrufen? Der Link wird sofort gesperrt. Bereits aufs iPhone geladene Termine können dort noch gespeichert bleiben, bis du das Abo entfernst.'))return;
  busy=true;const requestId=++generation;paint();
  try{
   await cloudRequest('/calendar/iphone','DELETE');
   if(requestId!==generation||!connected())return;
   shownUrl='';issuedAt='';active=false;loaded=true;paint();
   message('Abo widerrufen. Neue Zugriffe über den bisherigen Link sind gesperrt.');
  }catch(e){if(requestId===generation)message('Widerruf fehlgeschlagen: '+String(e.message||'Verbindungsfehler'))}
  finally{busy=false;paint()}
 });
 copy.addEventListener('click',async()=>{
  if(!shownUrl)return;
  try{
   if(navigator.clipboard?.writeText){
    await navigator.clipboard.writeText(shownUrl);
    message('Kalenderlink kopiert. Bitte vertraulich behandeln – jeder mit diesem Link kann deine geplanten Termine lesen.');
   }else{
    linkInput.focus();linkInput.select();
    message('Link ausgewählt. Bitte über Kopieren in die Zwischenablage übernehmen.');
   }
  }catch(_){
   linkInput.focus();linkInput.select();
   message('Bitte den markierten Link manuell kopieren.');
  }
 });
 document.addEventListener('st-cloud-credentials',()=>{
  ++generation;active=false;shownUrl='';issuedAt='';loaded=false;paint();
  if(cloudToken)setTimeout(refresh,2500);
  else message('Abgemeldet. Kalenderverwaltung ist nur mit Anmeldung verfügbar.');
 });
 window.addEventListener('focus',refresh);
 window.addEventListener('online',refresh);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
 setTimeout(refresh,1500);
 setTimeout(()=>{if(!loaded&&connected())refresh()},6500);
 paint();
 message('Kalenderabo wird nach der Cloud-Anmeldung geladen.');
})();
