/* Trae's tongues: everything Trae says on the road, in five languages. Made here on the phone, from fixed sentences: nothing is sent anywhere.
   English lives where it always did (index.html). This file holds the other four. Street names stay as they are on the signs. */
(function(root){
'use strict';
var CYCLE=['en','fr','de','zh','es'];      // alphabetical by name: English, French, German, Mandarin, Spanish
var ABOUT={
  en:{code:'ENG',name:'English',tag:'en-US',like:[/^en[-_]US/i,/^en/i],hello:'I speak English.'},
  fr:{code:'FRE',name:'French',tag:'fr-FR',like:[/^fr[-_]FR/i,/^fr/i],hello:'Je parle français.'},
  de:{code:'GER',name:'German',tag:'de-DE',like:[/^de[-_]DE/i,/^de/i],hello:'Ich spreche Deutsch.'},
  zh:{code:'MAN',name:'Mandarin',tag:'zh-CN',like:[/^(zh[-_](CN|Hans)|cmn)/i,/^zh(?![-_](HK|TW|Hant))/i],hello:'我说中文。'},   // never Cantonese
  es:{code:'SPA',name:'Spanish',tag:'es-US',like:[/^es[-_](US|MX)/i,/^es/i],hello:'Hablo español.'}
};
function big(s){return s.charAt(0).toUpperCase()+s.slice(1)}
function small(s){return s.charAt(0).toLowerCase()+s.slice(1)}
/* how far: the same rounding as the screen, with the unit said in full */
function parts(m,imp){
  if(imp){var ft=m*3.28084;if(ft<1000)return[Math.max(50,Math.round(ft/50)*50),'ft'];var mi=m/1609.344;return[mi<10?Math.round(mi*10)/10:Math.round(mi),'mi']}
  if(m<1000)return[Math.max(10,Math.round(m/10)*10),'m'];var km=m/1000;return[km<10?Math.round(km*10)/10:Math.round(km),'km'];
}
function num(n,l){try{return n.toLocaleString(ABOUT[l].tag,{useGrouping:false})}catch(e){return String(n)}}
var UNIT={
  fr:{ft:['pied','pieds'],mi:['mile','miles'],m:['mètre','mètres'],km:['kilomètre','kilomètres'],one:function(n){return n<2}},
  de:{ft:['Fuß','Fuß'],mi:['Meile','Meilen'],m:['Meter','Meter'],km:['Kilometer','Kilometer'],one:function(n){return n===1}},
  es:{ft:['pie','pies'],mi:['milla','millas'],m:['metro','metros'],km:['kilómetro','kilómetros'],one:function(n){return n===1}},
  zh:{ft:['英尺','英尺'],mi:['英里','英里'],m:['米','米'],km:['公里','公里'],one:function(){return false}}
};
function dist(l,m,imp,after){
  var p=parts(m,imp),u=UNIT[l],w=u[p[1]][u.one(p[0])?0:1];
  if(l==='de'&&after){if(p[0]===1)return(p[1]==='mi'?'einer Meile':'einem '+w);if(p[1]==='m')w='Metern';if(p[1]==='km')w='Kilometern'}
  if(l==='de'&&p[0]===1&&p[1]==='mi')return'eine Meile';
  if(l==='es'&&p[0]===1)return p[1]==='mi'?'una milla':'un '+w;
  return num(p[0],l)+(l==='zh'?'':' ')+w;
}
function when(l,sec,now){
  var a=new Date(now||Date.now()),d=new Date(a.getTime()+sec*1000),tag=ABOUT[l].tag,t=d.toLocaleTimeString(tag,{hour:'numeric',minute:'2-digit'}),
      days=Math.round((new Date(d.getFullYear(),d.getMonth(),d.getDate())-new Date(a.getFullYear(),a.getMonth(),a.getDate()))/864e5),
      day=days<=0?'':days===1?{fr:'demain',de:'morgen',zh:'明天',es:'mañana'}[l]:(l==='es'?'el ':l==='de'?'am ':'')+d.toLocaleDateString(tag,{weekday:'long'});
  if(l==='zh')return day+t;
  return(day?day+' ':'')+(l==='fr'?'à ':l==='de'?'um ':/^1:/.test(t)?'a la ':'a las ')+t;
}
/* one turn. st is a step as the app knows it (see mtxt in index.html) */
function way(mod){var s=/right/.test(mod||'')?'r':/left/.test(mod||'')?'l':'';return{side:s,how:/slight/.test(mod||'')?'slight':/sharp/.test(mod||'')?'sharp':''}}
function heading(b){return b==null?-1:Math.round(b/45)%8}
var TURN={
  fr:function(t,m,st,w,on){
    var s=w.side==='r'?'à droite':w.side==='l'?'à gauche':'tout droit',d=(w.how==='slight'?'légèrement ':w.how==='sharp'?'franchement ':'')+s,sur=on?' sur '+on:'';
    switch(t){
      case'depart':var c=heading(m.bearing_after);return c<0?'Démarrez'+sur:'Dirigez-vous vers '+['le nord','le nord-est','l’est','le sud-est','le sud','le sud-ouest','l’ouest','le nord-ouest'][c]+sur;
      case'arrive':return'Vous êtes arrivé'+(w.side?', sur la '+(w.side==='r'?'droite':'gauche'):'');
      case'uturn':return'Faites demi-tour'+sur;
      case'turn':return'Tournez '+d+sur;
      case'merge':return'Insérez-vous '+(w.side?s:'dans la circulation')+sur;
      case'on ramp':return'Prenez la bretelle'+(w.side?' '+s:'')+sur;
      case'off ramp':return'Prenez la sortie'+(st.exit_no?' '+st.exit_no:'')+(w.side?' '+s:'')+(st.toward?' vers '+st.toward:sur);
      case'ferry':return'Prenez le ferry';case'ferry end':return'Quittez le ferry'+sur;
      case'fork':return'À la bifurcation, '+(w.side?'restez '+s:'continuez tout droit')+sur;
      case'end of road':return'Au bout de la route, tournez '+d+sur;
      case'roundabout':return m.exit?'Au rond-point, prenez la '+(['','première','deuxième','troisième','quatrième','cinquième','sixième'][m.exit]||m.exit+'e')+' sortie'+sur:'Prenez le rond-point'+sur;
      case'roundabout turn':return'Au rond-point, tournez '+d+sur;
      case'exit roundabout':return'Sortez du rond-point'+sur;
      default:return'Continuez '+(w.side?d:'tout droit')+sur}},
  de:function(t,m,st,w,on){
    var s=w.side==='r'?'rechts':w.side==='l'?'links':'geradeaus',d=(w.how==='slight'?'leicht ':w.how==='sharp'?'scharf ':'')+s,auf=on?' auf '+on:'';
    switch(t){
      case'depart':var c=heading(m.bearing_after);return c<0?'Fahren Sie los'+auf:'Fahren Sie nach '+['Norden','Nordosten','Osten','Südosten','Süden','Südwesten','Westen','Nordwesten'][c]+auf;
      case'arrive':return'Sie haben Ihr Ziel erreicht'+(w.side?', es liegt '+s:'');
      case'uturn':return'Wenden Sie'+auf;
      case'turn':return'Biegen Sie '+d+' ab'+auf;
      case'merge':return'Fädeln Sie sich '+(w.side?s+' ':'')+'ein'+auf;
      case'on ramp':return'Nehmen Sie '+(w.side?s+' ':'')+'die Auffahrt'+auf;
      case'off ramp':return'Nehmen Sie '+(w.side?s+' ':'')+'die Ausfahrt'+(st.exit_no?' '+st.exit_no:'')+(st.toward?' Richtung '+st.toward:auf);
      case'ferry':return'Nehmen Sie die Fähre';case'ferry end':return'Verlassen Sie die Fähre'+auf;
      case'fork':return(w.side?'Halten Sie sich an der Gabelung '+s:'Fahren Sie an der Gabelung geradeaus')+auf;
      case'end of road':return'Biegen Sie am Ende der Straße '+d+' ab'+auf;
      case'roundabout':return m.exit?'Nehmen Sie im Kreisverkehr die '+(['','erste','zweite','dritte','vierte','fünfte','sechste'][m.exit]||m.exit+'.')+' Ausfahrt'+auf:'Fahren Sie in den Kreisverkehr'+auf;
      case'roundabout turn':return'Biegen Sie im Kreisverkehr '+d+' ab'+auf;
      case'exit roundabout':return'Verlassen Sie den Kreisverkehr'+auf;
      default:return'Fahren Sie '+(w.side?d:'geradeaus')+' weiter'+auf}},
  es:function(t,m,st,w,on){
    var s=w.side==='r'?'a la derecha':w.side==='l'?'a la izquierda':'recto',d=(w.how==='slight'?'ligeramente ':w.how==='sharp'?'cerrado ':'')+s,en=on?' en '+on:'',por=on?' por '+on:'';
    switch(t){
      case'depart':var c=heading(m.bearing_after);return c<0?'Avance'+por:'Diríjase hacia el '+['norte','noreste','este','sureste','sur','suroeste','oeste','noroeste'][c]+por;
      case'arrive':return'Ha llegado a su destino'+(w.side?', '+s:'');
      case'uturn':return'Dé vuelta en U'+en;
      case'turn':return'Gire '+d+en;
      case'merge':return'Incorpórese'+(w.side?' '+s:' al tráfico')+en;
      case'on ramp':return'Tome la rampa'+(w.side?' '+s:'')+(on?' hacia '+on:'');
      case'off ramp':return'Tome la salida'+(st.exit_no?' '+st.exit_no:'')+(w.side?' '+s:'')+(st.toward||on?' hacia '+(st.toward||on):'');
      case'ferry':return'Tome el ferry';case'ferry end':return'Salga del ferry'+por;
      case'fork':return'En la bifurcación, '+(w.side?'manténgase '+s:'siga recto')+por;
      case'end of road':return'Al final de la calle, gire '+d+en;
      case'roundabout':return m.exit?'En la rotonda, tome la '+(['','primera','segunda','tercera','cuarta','quinta','sexta'][m.exit]||m.exit+'.ª')+' salida'+en:'Entre en la rotonda'+en;
      case'roundabout turn':return'En la rotonda, gire '+d+en;
      case'exit roundabout':return'Salga de la rotonda'+por;
      default:return'Continúe '+(w.side?d:'recto')+por}},
  zh:function(t,m,st,w,on){
    var s=w.side==='r'?'右':'左',d=w.side?(w.how==='slight'?'向'+s+'前方行驶':w.how==='sharp'?'向'+s+'急转弯':s+'转'):'直行',jin=on?'，进入'+on:'',yan=on?'，沿'+on+'行驶':'';
    switch(t){
      case'depart':var c=heading(m.bearing_after);return(c<0?'出发':'向'+['北','东北','东','东南','南','西南','西','西北'][c]+'行驶')+yan;
      case'arrive':return'您已到达目的地'+(w.side?'，目的地在'+s+'侧':'');
      case'uturn':return'掉头'+jin;
      case'turn':return d+jin;
      case'merge':return(w.side?'向'+s:'')+'并入车流'+jin;
      case'on ramp':return(w.side?'从'+s+'侧':'')+'驶入匝道'+jin;
      case'off ramp':return(w.side?'从'+s+'侧':'从')+(st.exit_no?st.exit_no+'号':'')+'出口驶出'+(st.toward?'，往'+st.toward+'方向':jin);
      case'ferry':return'乘坐渡轮';case'ferry end':return'驶离渡轮'+jin;
      case'fork':return'在岔路口'+(w.side?'靠'+s+'行驶':'直行')+jin;
      case'end of road':return'在道路尽头'+d+jin;
      case'roundabout':return'进入环岛'+(m.exit?'，从第'+m.exit+'个出口驶出':'')+jin;
      case'roundabout turn':return'在环岛'+d+jin;
      case'exit roundabout':return'驶出环岛'+jin;
      default:return(w.side?d:'继续直行')+yan}}
};
function turn(l,st){
  var m=st.maneuver||{},t=m.type,mod=m.modifier;
  if(mod==='uturn'&&(t==='turn'||t==='continue'))t='uturn';
  t={rotary:'roundabout','exit rotary':'exit roundabout'}[t]||t;
  return TURN[l](t,m,st,way(mod),st.name||'');
}
/* o: st (step), d (metres), arrive, now (say the turn itself, without the distance) */
function callout(l,o){
  var stop=l==='zh'?'。':'.';
  if(o.arrive){
    if(o.now)return{fr:'Votre destination est juste devant vous.',de:'Ihr Ziel liegt direkt vor Ihnen.',zh:'目的地就在前方。',es:'Su destino está justo adelante.'}[l];
    var k=dist(l,o.d,o.imp,true);return{fr:'Votre destination est dans '+k+'.',de:'Ihr Ziel erreichen Sie in '+k+'.',zh:'距离目的地还有'+k+'。',es:'Su destino está a '+k+'.'}[l]}
  var s=turn(l,o.st);if(o.now)return s+stop;
  var a=dist(l,o.d,o.imp,true);
  return l==='zh'?a+'后，'+s+stop:{fr:'Dans ',de:'In ',es:'En '}[l]+a+(l==='de'?' ':', ')+small(s)+stop;
}
/* o: to, sec, m, live, imp */
function trip(l,o){
  var t=when(l,o.sec,o.at),k=dist(l,o.m,o.imp);
  return{fr:(o.live?'':'Aperçu du trajet. ')+'Destination : '+o.to+'. Arrivée '+t+'. Encore '+k+'.',
    de:(o.live?'':'Routenvorschau. ')+'Ziel: '+o.to+'. Ankunft '+t+'. Noch '+k+'.',
    zh:(o.live?'':'路线预览。')+'目的地：'+o.to+'。预计'+t+'到达，还有'+k+'。',
    es:(o.live?'':'Vista previa de la ruta. ')+'Destino: '+o.to+'. Llegada '+t.replace(/\.$/,'')+'. Faltan '+k+'.'}[l];
}
/* what the camera sees. a is an announcement from the live narration. Short and plain: no jokes, nothing a wrong word could turn into "safe" */
var SEEN={
  fr:{car:['voiture','voitures'],truck:['camion','camions'],bus:['bus','bus'],vehicle:['véhicule','véhicules'],person:['piéton','piétons'],ahead:'devant',left:'à gauche',right:'à droite',n:['deux','trois','plusieurs']},
  de:{car:['Auto','Autos'],truck:['Lastwagen','Lastwagen'],bus:['Bus','Busse'],vehicle:['Fahrzeug','Fahrzeuge'],person:['Fußgänger','Fußgänger'],ahead:'voraus',left:'links',right:'rechts',n:['zwei','drei','mehrere']},
  es:{car:['carro','carros'],truck:['camión','camiones'],bus:['autobús','autobuses'],vehicle:['vehículo','vehículos'],person:['peatón','peatones'],ahead:'adelante',left:'a la izquierda',right:'a la derecha',n:['dos','tres','varios']},
  zh:{car:'汽车',truck:'卡车',bus:'公交车',vehicle:'车辆',person:'行人',ahead:'前方',left:'左侧',right:'右侧',n:['两','三','多']}
};
/* the corridor's names for it, when it is sure */
var LANE={
  fr:{own:{ahead:'dans votre voie'},next:{left:'dans la voie de gauche',right:'dans la voie de droite',both:' dans les voies des deux côtés'},beside:{left:'juste à côté de votre voie, à gauche',right:'juste à côté de votre voie, à droite'},far:{left:'au loin sur la gauche',right:'au loin sur la droite'}},
  de:{own:{ahead:'in Ihrer Spur'},next:{left:'in der Spur links von Ihnen',right:'in der Spur rechts von Ihnen',both:' in den Spuren links und rechts'},beside:{left:'direkt links neben Ihrer Spur',right:'direkt rechts neben Ihrer Spur'},far:{left:'weit links',right:'weit rechts'}},
  es:{own:{ahead:'en su carril'},next:{left:'en el carril de la izquierda',right:'en el carril de la derecha',both:' en los carriles de ambos lados'},beside:{left:'justo al lado de su carril, a la izquierda',right:'justo al lado de su carril, a la derecha'},far:{left:'lejos, a la izquierda',right:'lejos, a la derecha'}},
  zh:{own:{ahead:'您的车道上'},next:{left:'左侧车道上',right:'右侧车道上',both:'左右两侧车道上'},beside:{left:'紧邻您车道的左侧',right:'紧邻您车道的右侧'},far:{left:'左侧较远处',right:'右侧较远处'}}
};
function one(g){return g==='people'?'person':g==='buses'?'bus':String(g||'vehicle').replace(/s$/,'')}
function road(l,a){
  var W=SEEN[l],named=a.where&&LANE[l][a.where]&&LANE[l][a.where][a.zone],z=named||W[a.zone],n=a.count||1,q=W.n[Math.min(n,4)-2],v=one(a.vcLabel||a.label),g=one(a.groupLabel||a.label);
  if(!W[v])v='vehicle';if(!W[g])g='vehicle';
  if(l==='zh'){var some=q+(g==='person'?'名':'辆')+(g==='vehicle'?'车':W[g]);
    switch(a.type){
      case'group':return z+'有'+some+'。';
      case'very_close':return'注意，'+z+W[v]+'很近。';
      case'group_very_close':return'注意，'+z+'有'+some+'，其中一'+(g==='person'?'名':'辆')+'很近。';
      case'both':return(named||'左右两侧')+'都有'+W[g]+'。';
      case'both_very_close':return'注意，'+(named||'左右两侧')+W[g]+'很近。';
      default:return z+'有'+W[v]+'。'}}
  var look={fr:'Attention, ',de:'Achtung, ',es:'Cuidado, '}[l],near={fr:' très proche',de:' sehr nah',es:' muy cerca'}[l],nears=l==='fr'?' très proches':near,
      both={fr:' des deux côtés',de:' auf beiden Seiten',es:' a ambos lados'}[l];if(named)both=named;
  switch(a.type){
    case'group':return big(q+' '+W[g][1]+' '+z+'.');
    case'very_close':return look+W[v][0]+near+' '+z+'.';
    case'group_very_close':return look+q+' '+W[g][1]+' '+z+', '+{fr:'un très proche.',de:(g==='vehicle'||g==='car'?'eins':'einer')+' sehr nah.',es:'uno muy cerca.'}[l];
    case'both':return big(W[g][1])+both+'.';
    case'both_very_close':return look+W[g][1]+nears+both+'.';
    default:return big(W[v][0]+' '+z+'.')}
}
var SAY={on:{fr:'Voix activée.',de:'Stimme an.',zh:'语音已开启。',es:'Voz activada.'},ready:{fr:'Votre itinéraire est prêt.',de:'Ihre Route ist fertig.',zh:'路线已准备好。',es:'Su ruta está lista.'},route:{fr:'Nouvel itinéraire. ',de:'Neue Route. ',zh:'新路线。',es:'Nueva ruta. '}};

var now='en';try{var kept=localStorage.getItem('trae-lang');if(ABOUT[kept])now=kept}catch(e){}
function voices(){try{return speechSynthesis.getVoices()||[]}catch(e){return[]}}
function pick(l,list){
  for(var i=0;i<ABOUT[l].like.length;i++){var ok=(list||voices()).filter(function(v){return ABOUT[l].like[i].test(v.lang)});
    if(ok.length)return ok.filter(function(v){return/google|natural|enhanced/i.test(v.name)})[0]||ok[0]}
  return null}
function can(l,list){list=list||voices();return l==='en'||!list.length||!!pick(l,list)}   // an empty list means that the phone does not say, not that it cannot
root.TreadTongue={
  cycle:CYCLE,about:ABOUT,turn:turn,callout:callout,trip:trip,road:road,dist:dist,when:when,pick:pick,can:can,
  lang:function(){return can(now)?now:'en'},
  other:function(){var l=can(now)?now:'en';return l==='en'?null:l},
  say:function(k){var l=root.TreadTongue.other();return l?SAY[k][l]:null},
  after:function(list){var i=CYCLE.indexOf(can(now,list)?now:'en');for(var k=1;k<=CYCLE.length;k++){var l=CYCLE[(i+k)%CYCLE.length];if(can(l,list))return l}return'en'},
  set:function(l){if(!ABOUT[l])return;now=l;try{localStorage.setItem('trae-lang',l)}catch(e){}}
};
if(typeof module!=='undefined'&&module.exports)module.exports=root.TreadTongue;
})(typeof window!=='undefined'?window:globalThis);
