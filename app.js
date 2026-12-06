'use strict';

const EVENTS = [
  { id:'concert', venueId:'yes24', type:'콘서트', title:'BLUE HOUR LIVE', subtitle:'푸른 순간에 만나는 우리의 음악', place:'YES24 LIVE HALL', dates:'2026.12.12 – 12.13', price:110000, sessions:['12월 12일 (토) 18:00','12월 13일 (일) 17:00'], duration:'120분', age:'만 7세 이상', posterTitle:'BLUE<br>HOUR', posterSub:'LIVE CONCERT · 2026', serial:'12.12 — 12.13', rows:6, cols:10, seed:2 },
  { id:'idol', category:'concert', venueId:'gocheok-concert', type:'콘서트', title:'STELLAR SEVEN : DOME LIVE', subtitle:'무대와 시야를 먼저 확인하는 돔 콘서트 리허설', place:'고척스카이돔', dates:'2026.12.19 – 12.20', price:143000, sessions:['12월 19일 (토) 18:00','12월 20일 (일) 17:00'], duration:'약 150분', age:'만 7세 이상', posterTitle:'STELLAR<br>SEVEN', posterSub:'DOME LIVE · REHEARSAL', serial:'12.19 — 12.20', rows:7, cols:12, seed:11 },
  { id:'baseball', venueId:'gocheok', type:'야구', title:'서울 웨이브스 vs 부산 스파크스', subtitle:'관중석에서 시작되는 오늘의 응원', place:'고척스카이돔', dates:'2027.03.20 – 03.21', price:25000, sessions:['3월 20일 (토) 14:00','3월 21일 (일) 14:00'], duration:'경기 종료 시까지', age:'전체 관람가', posterTitle:'PLAY<br>BALL.', posterSub:'WAVES × SPARKS', serial:'03.20 — 03.21', rows:5, cols:8, seed:5 },
  { id:'football', venueId:'worldcup', type:'축구', title:'서울 유나이티드 vs 인천 블루', subtitle:'같은 경기, 우리만의 시선', place:'서울월드컵경기장 (상암)', dates:'2027.03.27 – 03.28', price:25000, sessions:['3월 27일 (토) 16:00','3월 28일 (일) 16:00'], duration:'약 120분', age:'전체 관람가', posterTitle:'OUR<br>HOME.', posterSub:'SEOUL × INCHEON', serial:'03.27 — 03.28', rows:6, cols:10, seed:8 }
].map(event => ({...event, zones:window.MatchaVenues.get(event.venueId).zones.map(zone=>({...zone,price:zone.price??event.price,grade:zone.grade??'연습석'}))}));
const STAGES = ['공연·회차','대기 안내','좌석 선택','예매정보','모의결제'];
const app = document.querySelector('#app');
const dialog = document.querySelector('#exit-dialog');
const bookingDialog = document.querySelector('#detail-booking-dialog');
const state = { page:'home', detailTab:'info', event:null, category:'all', search:'', session:0, mode:'guide', prepared:false, zone:0, seats:[], payment:'card', paymentConfirmed:false, holdUntil:0, receipt:null, legacyComplete:false, seconds:10, queueRemaining:12, openAt:0, queueEndsAt:0, startTime:0, completeTime:null, historyEntry:false, competitionStartedAt:0 };
let stageTimer = null;
let competitionTimer = null;
let paymentController = null;
let paymentGeneration = 0;
let toastTimer = null;
let pendingExit = null;
let communityMounted = false;
let communityRoom = '';
const SESSION_KEY = 'matchapizza:rehearsal:v1';
const OPEN_DELAY = 10000;
const QUEUE_DELAY = 12000;
const HOLD_DURATION = 5 * 60 * 1000;
const BOOKING_FEE = 1000;
const SESSION_MAX_AGE = 24 * 60 * 60 * 1000;
const formatTime = value => { const date = new Date(value); return [date.getHours(),date.getMinutes(),date.getSeconds()].map(part=>String(part).padStart(2,'0')).join(':'); };

function clearSession() { try { sessionStorage.removeItem(SESSION_KEY); } catch {} }
function persistSession() {
  if (!state.event || state.page === 'home') { clearSession(); return true; }
  const snapshot = {
    version:state.legacyComplete?1:2, eventId:state.event.id, page:state.page, detailTab:state.detailTab, session:state.session,
    mode:state.mode, prepared:state.prepared, zone:state.zone,
    seats:state.seats.map(seat=>seat.key), payment:state.payment,
    paymentConfirmed:state.paymentConfirmed, holdUntil:state.holdUntil, receipt:state.receipt, openAt:state.openAt,
    queueEndsAt:state.queueEndsAt, startTime:state.startTime, completeTime:state.completeTime, competitionStartedAt:state.competitionStartedAt
  };
  try { sessionStorage.setItem(SESSION_KEY,JSON.stringify(snapshot)); return true; }
  catch { return false; }
}
function restoredSeats(keys,event) {
  if (!Array.isArray(keys) || keys.length > 2 || new Set(keys).size !== keys.length) throw new Error('Invalid seats');
  return keys.map(key=>{
    if (typeof key !== 'string') throw new Error('Invalid seat');
    const [zoneId,row,numberText,...extra] = key.split(':');
    const zoneIndex = event.zones.findIndex(zone=>zone.id===zoneId);
    const zone = event.zones[zoneIndex];
    const number = Number(numberText), rowIndex = typeof row==='string'?row.charCodeAt(0)-65:-1;
    if (!zone || extra.length || !/^[A-Z]$/.test(row) || rowIndex < 0 || rowIndex >= event.rows ||
      !Number.isInteger(number) || number < 1 || number > event.cols || String(number)!==numberText ||
      (rowIndex*7+(number-1)*3+event.seed+zoneIndex*5)%13<3) throw new Error('Invalid seat');
    return {key,zoneName:zone.name,grade:zone.grade,row,number,price:zone.price};
  });
}
function restoreSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return '';
    const saved = JSON.parse(raw), now = Date.now();
    const event = EVENTS.find(item=>item.id===saved.eventId);
    const pages = ['detail','opening','waiting','seats','review','payment','complete'];
    if (![1,2].includes(saved.version) || !event || !pages.includes(saved.page) ||
      !Number.isInteger(saved.session) || saved.session < 0 || saved.session >= event.sessions.length ||
      !['guide','solo'].includes(saved.mode) || !Number.isInteger(saved.zone) || saved.zone < 0 || saved.zone >= event.zones.length ||
      !['card','easy'].includes(saved.payment) || typeof saved.prepared !== 'boolean' || typeof saved.paymentConfirmed !== 'boolean') throw new Error('Invalid session');
    const seats = restoredSeats(saved.seats,event);
    if (saved.page !== 'detail') {
      if (!saved.prepared || !Number.isFinite(saved.startTime) || saved.startTime <= 0 ||
        now-saved.startTime > SESSION_MAX_AGE || saved.startTime > now+1000 ||
        !Number.isFinite(saved.openAt) || saved.openAt < saved.startTime || saved.openAt > saved.startTime+OPEN_DELAY+1000) throw new Error('Invalid opening time');
    }
    if (saved.page === 'waiting' && (!Number.isFinite(saved.queueEndsAt) || saved.queueEndsAt < saved.openAt || saved.queueEndsAt > now+QUEUE_DELAY+1000)) throw new Error('Invalid queue time');
    if (['review','payment','complete'].includes(saved.page) && !seats.length) throw new Error('Missing seat');
    if (saved.page === 'complete' && (!saved.paymentConfirmed || !Number.isFinite(saved.completeTime) || saved.completeTime < saved.startTime || saved.completeTime > now+1000)) throw new Error('Invalid completion');
    Object.assign(state,{
      page:saved.page,detailTab:['info','venue','view','community'].includes(saved.detailTab)?saved.detailTab:'info',event,session:saved.session,mode:saved.mode,prepared:saved.prepared,zone:saved.zone,seats,
      payment:saved.payment,paymentConfirmed:saved.page==='complete'&&saved.paymentConfirmed,
      holdUntil:Number.isFinite(saved.holdUntil)?saved.holdUntil:0,receipt:null,legacyComplete:saved.version===1&&saved.page==='complete',
      openAt:saved.page==='detail'?0:saved.openAt,queueEndsAt:Number.isFinite(saved.queueEndsAt)?saved.queueEndsAt:0,
      startTime:saved.page==='detail'?0:saved.startTime,completeTime:saved.page==='complete'?saved.completeTime:null,
      competitionStartedAt:Number.isFinite(saved.competitionStartedAt)&&saved.competitionStartedAt>=saved.startTime&&saved.competitionStartedAt<=now+1000?saved.competitionStartedAt:0,
      historyEntry:history.state?.rehearsal===true
    });
    if (saved.version === 2 && saved.page === 'complete') {
      const receipt = saved.receipt;
      const providers = {card:['신한카드','KB국민카드','현대카드','삼성카드','롯데카드','우리카드','하나카드','NH농협카드'],easy:['카카오페이','네이버페이','토스페이']};
      if (!receipt || receipt.method !== saved.payment || !providers[receipt.method]?.includes(receipt.provider) ||
          receipt.amount !== totalPrice() || !Number.isFinite(receipt.approvedAt) || receipt.approvedAt < saved.startTime || receipt.approvedAt > saved.completeTime ||
          ![0,2,3].includes(receipt.installment) || typeof receipt.approvalCode !== 'string' || !/^MP-[A-Z0-9-]{6,30}$/.test(receipt.approvalCode)) throw new Error('Invalid receipt');
      state.receipt=receipt;
    }
    if (['review','payment'].includes(state.page) || (state.page==='seats' && state.holdUntil)) {
      if (!state.holdUntil || state.holdUntil <= now || state.holdUntil > now+HOLD_DURATION+1000 || state.holdUntil < state.startTime) {
        state.page='seats';state.seats=[];state.holdUntil=0;state.receipt=null;state.paymentConfirmed=false;
        return '좌석 확보 시간이 끝났어요. 좌석을 다시 선택해 주세요.';
      }
    }
    const wasReload = performance.getEntriesByType('navigation')[0]?.type === 'reload';
    if (state.page === 'opening' && wasReload && now >= state.openAt) {
      state.page='waiting';state.queueEndsAt=now+QUEUE_DELAY;state.queueRemaining=12;
      return '오픈을 확인했어요. 대기열에 입장했어요.';
    }
    if (state.page === 'waiting') {
      state.queueRemaining=Math.max(0,Math.ceil((state.queueEndsAt-now)/1000));
      if (!state.queueRemaining) state.page='seats';
    }
    if (state.page === 'opening' && wasReload) return '아직 오픈 전이에요. 오픈 시각에 다시 새로고침해 주세요.';
    return '';
  } catch { clearSession();state.page='home';state.event=null;state.seats=[];state.holdUntil=0;state.receipt=null;return ''; }
}


const money = amount => `${amount.toLocaleString('ko-KR')}원`;
const escapeHTML = text => String(text).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const isActive = () => ['opening','waiting','seats','review','payment'].includes(state.page);
const eventById = id => EVENTS.find(item => item.id === id);
const ticketPrice = () => state.seats.reduce((total,seat) => total + seat.price,0);
const bookingFee = () => state.legacyComplete?0:state.seats.length * BOOKING_FEE;
const totalPrice = () => ticketPrice() + bookingFee();
const seatLabel = seat => `${seat.zoneName} ${seat.row}열 ${seat.number}번`;

function updateClock() { const now = new Date(); const clock = document.querySelector('#live-clock'); clock.textContent = [now.getHours(),now.getMinutes(),now.getSeconds()].map(value=>String(value).padStart(2,'0')).join(':'); clock.dateTime=now.toISOString(); }
updateClock();
let clockTimer = window.setInterval(updateClock,1000);
window.addEventListener('pagehide',()=> { persistSession();clearStageTimer();destroyPayment();window.clearInterval(clockTimer); });
window.addEventListener('pageshow',event => { if(event.persisted){ updateClock();window.clearInterval(clockTimer);clockTimer=window.setInterval(updateClock,1000);render(); } });
window.addEventListener('beforeunload',event => { if(isActive() && !persistSession()){ event.preventDefault();event.returnValue=''; } });
window.addEventListener('popstate',()=> { if(isActive()){ history.pushState({rehearsal:true},'',location.pathname + location.search); state.historyEntry=true; requestExit(()=>goHome()); } else if(state.page!=='home'){goHome();} });

function clearStageTimer() { if(stageTimer!==null){window.clearInterval(stageTimer);stageTimer=null;} if(competitionTimer!==null){window.clearInterval(competitionTimer);competitionTimer=null;} }
function toast(message) { const node = document.querySelector('#toast'); node.textContent=message;node.classList.add('visible');window.clearTimeout(toastTimer);toastTimer=window.setTimeout(()=>node.classList.remove('visible'),3200); }
function goHome() { clearStageTimer();resetCheckout();state.page='home';state.event=null;state.seats=[];state.prepared=false;state.paymentConfirmed=false;state.historyEntry=false;state.openAt=0;state.queueEndsAt=0;state.startTime=0;state.completeTime=null;state.competitionStartedAt=0;clearSession();history.replaceState({rehearsal:false},'',location.pathname+location.search);render(); }
function requestExit(action) { if(!isActive()){action();return;} pendingExit=action;dialog.showModal(); }
document.querySelector('#exit-cancel').addEventListener('click',()=>{pendingExit=null;dialog.close();});
document.querySelector('#exit-confirm').addEventListener('click',()=>{dialog.close();const action=pendingExit;pendingExit=null;if(action)action();});
dialog.addEventListener('cancel',()=>{pendingExit=null;});
document.querySelector('[data-global="home"]').addEventListener('click',()=>requestExit(()=>{state.search='';state.category='all';document.querySelector('#search-input').value='';goHome();}));
document.querySelector('#search-form').addEventListener('submit',event=>{event.preventDefault();const query=document.querySelector('#search-input').value.trim();requestExit(()=>{state.search=query;state.category='all';goHome();});});
document.querySelectorAll('[data-category]').forEach(button=>button.addEventListener('click',()=>{const category=button.dataset.category;requestExit(()=>{state.category=category;state.search='';document.querySelector('#search-input').value='';goHome();});}));

function poster(event,extra='') { return `<div class="poster poster-${event.id} ${extra}" aria-hidden="true"><div class="poster-kicker">MATCHAPIZZA PRESENTS</div><div class="poster-title">${event.posterTitle}</div><div class="poster-sub">${event.posterSub}</div><div class="poster-graphic"></div><div class="poster-serial">${event.serial}<span>REHEARSAL ONLY</span></div></div>`; }
function renderHome() { const events=EVENTS.filter(event=>(state.category==='all'||(event.category||event.id)===state.category)&&(`${event.title} ${event.type} ${event.place}`.toLowerCase().includes(state.search.toLowerCase())));return `<div class="home-heading"><div><p class="eyebrow">TICKETING REHEARSAL</p><h1>내 자리, 미리 연습하고 잡자.</h1><p>실제 공연장 구역과 3D 시야를 살피고, 예매를 연습하세요.</p></div><div class="home-note"><span>처음 하는 티켓팅</span><strong>좌석도부터 미리 익혀보세요</strong></div></div><div class="section-head"><h2>${state.search?`‘${escapeHTML(state.search)}’ 검색 결과`:'어떤 티켓팅을 연습할까요?'}</h2><span>${events.length}개의 체험</span></div>${events.length?`<div class="event-grid">${events.map(event=>`<button class="event-card" type="button" data-action="event" data-event="${event.id}">${poster(event)}<div class="event-copy"><span class="event-type">${event.type}<span>가상 행사</span></span><h3 class="event-title">${event.title}</h3><p class="event-place">${event.place}</p><span class="venue-tag">실제 내부 사진 · 3D 시야 탐색</span><p class="event-dates">${event.dates}</p><div class="event-bottom"><span class="event-price">${money(Math.min(...event.zones.map(z=>z.price)))}<small>부터</small></span><span class="event-cta">연습하기 <span aria-hidden="true">↗</span></span></div></div></button>`).join('')}</div>`:'<div class="empty-state"><h2>검색 결과가 없어요</h2><p>공연장 이름이나 콘서트, 야구, 축구로 검색해 보세요.</p><button class="btn btn-secondary" data-action="clear-search">전체 체험 보기</button></div>'}${renderVenueGallery(events)}<div class="feature-ribbon"><span><b>↻</b> 새로고침 입장 연습</span><span><b>3D</b> 좌석에서 보는 무대와 경기장</span><a href="#community-root"><b>●</b> 공연별 Q&A 게시판</a></div><div class="home-how"><div><span>01</span><strong>공연 선택</strong><p>연습할 공연과 회차를 골라요.</p></div><div><span>02</span><strong>실전처럼 연습</strong><p>대기부터 결제까지 경험해요.</p></div><div><span>03</span><strong>자신 있게 도전</strong><p>헷갈린 단계는 다시 연습해요.</p></div></div>`; }
function stepIndex() { return ({detail:0,opening:0,waiting:1,seats:2,review:3,payment:4,complete:5})[state.page]??0; }
function flowHeader() { const index=stepIndex();return `<div class="utility-row"><button class="text-button" data-action="home">‹ 전체 체험</button><span class="breadcrumb">티켓팅 리허설 <span>/</span> ${state.event.type}</span></div><div class="flow-heading"><div><p class="flow-kicker">${state.page==='complete'?'REHEARSAL COMPLETE':'TICKETING REHEARSAL'}</p><h1 class="flow-title">${state.page==='detail'?'예매 전, 차근차근 준비해요.':state.page==='complete'?'첫 예매를 위한 연습, 완료!':state.event.title}</h1></div><span class="mode-badge">${state.mode==='guide'?'안내형 연습':'실전형 연습'}</span></div><ol class="steps" aria-label="예매 단계">${STAGES.map((label,i)=>`<li class="step ${index===i?'is-current':''} ${index>i?'is-complete':''}" ${index===i?'aria-current="step"':''}><span class="step-number">${index>i?'✓':String(i+1).padStart(2,'0')}</span><span class="step-label">${label}</span></li>`).join('')}</ol>`; }
function summary() {const e=state.event;return `<aside class="booking-aside"><section class="summary-panel"><h2 class="summary-heading">나의 예매 정보</h2><div class="summary-event">${poster(e,'summary-poster')}<div><span class="event-type">${e.type}</span><h3>${e.title}</h3><p>${e.place}</p></div></div><dl class="summary-lines"><div class="summary-line"><dt>관람일시</dt><dd>${e.sessions[state.session]}</dd></div><div class="summary-line"><dt>매수</dt><dd>${state.seats.length?`${state.seats.length}매`:'선택 전'}</dd></div><div class="summary-line summary-seat-line"><dt>좌석</dt><dd>${state.seats.length?state.seats.map(s=>`<span>${seatLabel(s)}</span>`).join(''):'선택 전'}</dd></div><div class="summary-line"><dt>예매수수료 <small>(연습용)</small></dt><dd>${money(bookingFee())}</dd></div></dl><div class="summary-total"><span>모의 결제 금액</span><strong>${money(totalPrice())}</strong></div><p class="summary-note">실제 금액이 청구되지 않습니다.</p></section><div class="aside-reminder"><span aria-hidden="true">◷</span><p>상단 시계로 시간을 확인하세요.<small>티켓링크 서버와 연결되지 않은 기기 시간입니다.</small></p></div></aside>`; }
function guide() { if(state.mode!=='guide')return ''; const guides={detail:['원하는 회차를 먼저 고르세요.','안내형은 단계별 도움말을 보여드려요.'],opening:['오픈 시각을 확인하고 기다려 주세요.','시간이 되면 새로고침을 눌러 입장해요.','브라우저 새로고침 버튼이나 F5도 사용할 수 있어요.'],waiting:['내 차례가 되면 좌석 선택으로 이동해요.','이 연습에서는 새로고침해도 대기 순서가 유지돼요.'],seats:['구역을 고른 다음 빈 좌석을 눌러요.','최대 2석 선택할 수 있어요.','좌석을 다시 누르면 선택이 해제돼요.'],review:['날짜, 좌석, 금액을 한 번 더 확인해요.','연습에서는 샘플 예매자 정보를 사용해요.'],payment:['결제수단과 카드사·할부를 골라요.','결제창에 표시된 체험 번호로 인증해요.','확보 시간이 끝나기 전에 결제를 마쳐요.']}; const items=guides[state.page];return items?`<section class="guide-panel"><h2 class="guide-title"><span aria-hidden="true">i</span> 지금은 이렇게 해보세요</h2><ul class="guide-list">${items.map(item=>`<li>${item}</li>`).join('')}</ul></section>`:''; }
function practiceGuide(){
  if(state.mode!=='guide'||!['opening','waiting','seats','review','payment'].includes(state.page))return '';
  const hints={opening:['오픈 시각과 상단 시계를 비교해요.','0초가 되면 새로고침을 눌러요.'],waiting:['순서가 되면 자동으로 입장해요.','안내형에서는 대기를 건너뛸 수 있어요.'],seats:['구역을 고르고 원하는 좌석을 눌러요.','아래의 선택 완료 버튼으로 넘어가요.'],review:['관람일·좌석·총금액을 확인해요.','모의결제로 이동해요.'],payment:['결제수단을 고르고 체험 인증을 진행해요.','마지막 승인 버튼까지 눌러요.']};
  return `<section class="practice-coach" aria-label="안내형 단계 도움말"><span class="practice-coach-index">${Math.max(1,stepIndex()+1)}</span><div><strong>안내형 · 지금은 이렇게 해보세요</strong><ol>${hints[state.page].map(item=>`<li>${item}</li>`).join('')}</ol></div></section>`;
}
function ensureCompetitionStarted(){
  if(state.page==='seats'&&state.mode==='solo'&&!state.competitionStartedAt)state.competitionStartedAt=Date.now();
}
function competitionSnapshot(){
  return window.MatchaCompetition.snapshot({event:state.event,zoneIndex:state.zone,mode:state.mode,startAt:state.competitionStartedAt,selectedKeys:state.seats.map(seat=>seat.key)});
}
function competitionBanner(){
  const data=competitionSnapshot();
  if(state.mode==='guide')return `<div class="guide-seat-state"><strong>안내형 · 좌석이 사라지지 않아요</strong><span>구역과 좌석을 천천히 살펴보세요.</span></div>`;
  return `<section class="competition-bar" aria-label="연습용 좌석 경쟁 현황"><div><strong>실전형 · 좌석 경쟁 진행 중</strong><p>다른 관객의 선택을 가정해 좌석이 빠르게 줄어들어요.</p><p class="competition-note">선택한 좌석은 확보 시간 동안 유지돼요.</p></div><div class="competition-count"><b id="competition-remaining">${data.remaining}</b><span>석 남음</span></div></section>`;
}
function syncCompetitionUI(){
  if(state.page!=='seats'||state.mode!=='solo')return;
  const data=competitionSnapshot(),z=state.event.zones[state.zone];
  app.querySelectorAll('[data-action="seat"]').forEach(button=>{
    const key=`${z.id}:${button.dataset.row}:${button.dataset.number}`;
    if(data.sold.has(key)&&!button.disabled){button.disabled=true;button.classList.add('is-taken','is-just-sold');button.innerHTML='<span aria-hidden="true">×</span>';button.setAttribute('aria-label',`${z.name} ${button.dataset.row}열 ${button.dataset.number}번 선택 불가`);button.setAttribute('aria-pressed','false');}
  });
  const count=document.querySelector('#competition-remaining');if(count)count.textContent=String(data.remaining);
}
function startCompetitionTimer(){
  if(state.mode!=='solo')return;
  syncCompetitionUI();competitionTimer=window.setInterval(syncCompetitionUI,220);
}
function panel(title,caption,body,number='') { return `<section class="panel"><div class="panel-head"><h2>${number?`<span class="panel-number">${number}</span>`:''}${title}</h2>${caption?`<p>${caption}</p>`:''}</div><div class="panel-body">${body}</div></section>`; }
function detailPage(){
  const e=state.event,photo=window.MatchaVenuePhotos?.[e.venueId==='gocheok-concert'?'gocheok':e.venueId]?.photos?.[0];
  return window.MatchaEventDetail.render({event:e,tab:state.detailTab,posterHTML:poster(e,'ed-poster'),
    venueHTML:venueOverview(),photo:photo?{src:photo.thumbnail||photo.src,credit:photo.credit,sourceUrl:photo.sourceUrl}:null,
    minPrice:Math.min(...e.zones.map(zone=>zone.price))});
}
function closeBookingSheet(){if(bookingDialog.open)bookingDialog.close();}
function openBookingSheet(){
  if(state.page!=='detail')return;
  const e=state.event;
  bookingDialog.innerHTML=`<header class="detail-booking-header"><div><span class="eyebrow">TICKETING REHEARSAL</span><h2 id="detail-booking-title">관람일과 연습 방식을 골라 주세요</h2></div><button type="button" data-book="close" aria-label="예매 선택창 닫기">×</button></header><div class="detail-booking-body"><p class="detail-booking-event">${escapeHTML(e.title)}<small>${escapeHTML(e.place)}</small></p><section><h3>관람 회차</h3><div class="session-list">${e.sessions.map((session,i)=>`<button type="button" class="session-button ${state.session===i?'selected':''}" data-book="session" data-index="${i}" aria-pressed="${state.session===i}"><span>${escapeHTML(session)}</span><span class="session-status">${state.session===i?'선택됨':'선택'}</span></button>`).join('')}</div></section><section><h3>연습 방식</h3><div class="mode-grid"><button type="button" class="mode-card ${state.mode==='guide'?'is-selected':''}" data-book="mode" data-mode="guide" aria-pressed="${state.mode==='guide'}"><span class="choice-title">안내형 <small>처음이라면 추천</small></span><span class="choice-caption">안내를 따라 천천히 익혀요</span><span class="mode-feature-list">단계별 도움말 · 좌석 소진 없음<br>대기 건너뛰기 가능</span><span class="choice-radio" aria-hidden="true"></span></button><button type="button" class="mode-card ${state.mode==='solo'?'is-selected':''}" data-book="mode" data-mode="solo" aria-pressed="${state.mode==='solo'}"><span class="choice-title">실전형</span><span class="choice-caption">빠르게 줄어드는 좌석에 도전해요</span><span class="mode-feature-list">도움말 없음 · 약 1초마다 좌석 소진<br>대기부터 결제까지 직접 진행</span><span class="choice-radio" aria-hidden="true"></span></button></div></section><p class="detail-booking-price">티켓 ${money(Math.min(...e.zones.map(z=>z.price)))}부터 <span>연습용 예매수수료 1매당 1,000원</span></p><label class="prep-check"><input id="detail-prepared" type="checkbox" ${state.prepared?'checked':''}><span>관람 회차와 연습용 가격을 확인했어요.</span></label><p class="detail-booking-note">실제 티켓 발급이나 결제 없이 진행하는 연습이에요.</p></div><div class="detail-booking-actions"><button type="button" class="btn btn-primary" data-book="begin" ${state.prepared?'':'disabled'}>티켓팅 연습 시작 →</button></div>`;
  bookingDialog.showModal();
}
bookingDialog.addEventListener('click',event=>{
  const button=event.target.closest('[data-book]');if(!button||button.disabled)return;
  if(button.dataset.book==='close'){closeBookingSheet();return;}
  if(button.dataset.book==='session'){
    const index=Number(button.dataset.index);if(!state.event||index<0||index>=state.event.sessions.length)return;
    state.session=index;state.prepared=false;
    bookingDialog.querySelectorAll('[data-book="session"]').forEach(node=>{const selected=Number(node.dataset.index)===index;node.classList.toggle('selected',selected);node.setAttribute('aria-pressed',String(selected));node.querySelector('.session-status').textContent=selected?'선택됨':'선택';});
    bookingDialog.querySelector('#detail-prepared').checked=false;bookingDialog.querySelector('[data-book="begin"]').disabled=true;
  }
  if(button.dataset.book==='mode'&&['guide','solo'].includes(button.dataset.mode)){
    state.mode=button.dataset.mode;
    bookingDialog.querySelectorAll('[data-book="mode"]').forEach(node=>{const selected=node.dataset.mode===state.mode;node.classList.toggle('is-selected',selected);node.setAttribute('aria-pressed',String(selected));});
  }
  if(button.dataset.book==='begin'){closeBookingSheet();begin();return;}
  persistSession();
});
bookingDialog.addEventListener('change',event=>{if(event.target.id==='detail-prepared'){state.prepared=event.target.checked;bookingDialog.querySelector('[data-book="begin"]').disabled=!state.prepared;persistSession();}});
function setDetailTab(tab){
  if(state.page!=='detail'||!['info','venue','view','community'].includes(tab))return;
  state.detailTab=tab;render();
  app.querySelector(`[data-action="detail-tab"][data-tab="${tab}"]`)?.focus({preventScroll:true});
}
function openingPage(){
  state.seconds=Math.max(0,Math.ceil((state.openAt-Date.now())/1000));
  const opened=state.seconds===0;
  return `<div class="booking-layout"><div class="booking-main">${panel('새로고침으로 예매에 입장해 보세요','오픈 시각이 되어도 자동 입장하지 않아요.',`<div class="ready-card ${opened?'is-open':''}"><span class="state-tag" id="opening-status">${opened?'오픈 완료':'오픈 예정'}</span><div class="opening-target"><span>연습 오픈 시각</span><time datetime="${new Date(state.openAt).toISOString()}">${formatTime(state.openAt)}</time><small>기기 시간 기준</small></div><div class="countdown-label">오픈까지 남은 시간</div><div class="countdown-number"><span id="countdown">${state.seconds}</span><small>초</small></div><p id="opening-instruction" role="status">${opened?'예매가 열렸어요. 새로고침을 눌러 입장하세요.':'시계가 오픈 시각이 되면 새로고침을 눌러 주세요.'}</p><div class="center-actions"><button class="btn btn-primary refresh-button" data-action="refresh-opening"><span aria-hidden="true">↻</span> 새로고침</button></div><p class="small muted">브라우저 새로고침 버튼·F5로도 입장할 수 있어요.<br>오픈 전에 새로고침해도 예정 시각은 바뀌지 않아요.</p></div>`)}<div class="bottom-actions"><button class="btn btn-secondary" data-action="back-detail">회차 다시 선택</button></div></div>${summary()}</div>`;
}
function waitingPage(){return `<div class="booking-layout"><div class="booking-main">${panel('내 차례를 기다리는 중이에요','순서가 되면 좌석 선택 화면으로 자동 이동합니다.',`<div class="waiting-card"><span class="state-tag">가상 대기열</span><div class="waiting-label">나의 대기순번</div><div class="queue-number"><span id="queue-number">126</span><span class="queue-unit">번째</span></div><div class="queue-stats"><div class="queue-stat"><span>예상 대기시간</span><strong id="queue-estimate">약 9–15초</strong></div><div class="queue-stat"><span>현재 단계</span><strong id="queue-stage">대기열 접속 완료</strong></div></div><div class="queue-track" aria-hidden="true"><span class="queue-fill" id="queue-fill" style="width:0%"></span></div><div class="waiting-next"><span>다음 행동</span><strong>입장 후 구역과 좌석을 선택하세요.</strong></div><p class="small muted">순번과 예상시간은 연습을 위한 시뮬레이션입니다.</p>${state.mode==='guide'?'<div class="center-actions"><button class="btn btn-secondary" data-action="skip-waiting">대기 건너뛰기</button></div>':''}</div>`)}<p class="waiting-footnote">이 연습에서는 새로고침해도 진행 내용이 유지돼요. 전체 체험으로 나가면 초기화돼요.</p></div>${summary()}</div>`;}
function seatMap(){const e=state.event,z=e.zones[state.zone];const snapshot=competitionSnapshot();const occupied=(r,c)=>window.MatchaCompetition.initialTaken(e,state.zone,r,c)||snapshot.sold.has(window.MatchaCompetition.keyFor(z,r,c));return `<div class="venue-map venue-${e.id}">${e.id==='baseball'?'<div class="field"><span>그라운드</span><div class="diamond"></div><small>홈플레이트</small></div>':`<div class="stage">${e.venueId==='worldcup'?'축구 경기장 / PITCH':'무대 / STAGE'}</div>`}<p class="map-direction">${e.id==='baseball'?'그라운드 방향 ↑':e.venueId==='worldcup'?'피치 방향 ↑':'무대 방향 ↑'} · ${z.name}</p><div class="seat-scroll"><div class="seat-map" aria-label="${z.name} 좌석 배치">${Array.from({length:e.rows},(_,r)=>{const row=String.fromCharCode(65+r);return `<div class="seat-row"><span class="row-label">${row}</span>${Array.from({length:e.cols},(_,c)=>{const key=`${z.id}:${row}:${c+1}`,selected=state.seats.some(s=>s.key===key),taken=occupied(r,c);return `<button type="button" class="seat ${selected?'is-selected':''} ${taken?'is-taken':''} ${c===e.cols/2?'aisle':''}" data-action="seat" data-row="${row}" data-number="${c+1}" ${taken?'disabled':''} aria-label="${z.name} ${row}열 ${c+1}번 ${taken?'선택 불가':selected?'선택됨':`${money(z.price)} 선택 가능`}" aria-pressed="${selected}">${taken?'<span aria-hidden="true">×</span>':c+1}</button>`;}).join('')}<span class="row-label">${row}</span></div>`;}).join('')}</div></div><div class="map-entry">${z.name} · 연습용 열·번호</div></div>`;}
function seatsPage(){const e=state.event;return `<div class="booking-layout"><div class="booking-main">${holdBanner()}${competitionBanner()}${panel('좌석을 선택해 주세요','구역을 선택한 뒤 원하는 좌석을 눌러주세요. 최대 2석까지 선택할 수 있어요.',`${venueOverview()}<div class="zone-tabs" aria-label="좌석 구역">${e.zones.map((zone,i)=>`<button type="button" class="zone-tab ${i===state.zone?'active':''}" data-action="zone" data-index="${i}" aria-pressed="${i===state.zone}"><strong>${zone.name}</strong><span>${zone.grade} · ${money(zone.price)}</span></button>`).join('')}</div><div class="seat-toolbar"><span class="section-label">${e.zones[state.zone].name} 좌석도</span><div class="seat-legend"><span class="legend-item"><i class="legend-dot available"></i>선택 가능</span><span class="legend-item"><i class="legend-dot selected"></i>선택</span><span class="legend-item"><i class="legend-dot occupied"></i>선택 불가</span></div></div>${seatMap()}<p class="seat-model-note">공식 구역 구성을 참고한 연습용 좌석도입니다. 열·번호·가격·잔여석은 실제 판매 정보와 다릅니다.</p><div class="seat-info"><div class="seat-info-header"><strong>선택한 좌석 <span>${state.seats.length}/2</span></strong>${state.seats.length?'<button class="text-button" data-action="clear-seats">초기화</button>':''}</div><div class="selection-chips">${state.seats.length?state.seats.map(seat=>`<span class="seat-chip">${seatLabel(seat)}<button type="button" data-action="remove-seat" data-key="${seat.key}" aria-label="${seatLabel(seat)} 선택 해제">×</button></span>`).join(''):'<span class="muted small">좌석을 선택하면 여기에 표시돼요.</span>'}</div></div>`)}<div class="bottom-actions"><button class="btn btn-secondary" data-action="back-detail">회차 다시 선택</button><button class="btn btn-primary" data-action="review" ${state.seats.length?'':'disabled'}>${state.seats.length?`${state.seats.length}석 선택 완료`:'좌석을 선택해 주세요'} <span aria-hidden="true">→</span></button></div></div>${summary()}</div>`;}
function reviewPage(){const e=state.event;return `<div class="booking-layout"><div class="booking-main">${holdBanner()}${panel('예매 정보를 확인해 주세요','관람일시와 좌석, 결제 금액을 확인해 주세요.',`<div class="review-grid"><div class="review-item"><span class="review-label">공연 / 경기</span><strong class="review-value">${e.title}</strong></div><div class="review-item"><span class="review-label">관람일시</span><strong class="review-value">${e.sessions[state.session]}</strong></div><div class="review-item"><span class="review-label">장소</span><strong class="review-value">${e.place}</strong></div><div class="review-item"><span class="review-label">티켓 수령</span><strong class="review-value">모바일 티켓 <small>(체험용)</small></strong></div></div><div class="table-wrap"><table class="price-table"><caption class="sr-only">선택한 좌석과 가격</caption><thead><tr><th scope="col">선택 좌석</th><th scope="col">매수</th><th scope="col">금액</th></tr></thead><tbody>${state.seats.map(seat=>`<tr><td>${seatLabel(seat)}<small>${seat.grade} / 일반</small></td><td>1매</td><td>${money(seat.price)}</td></tr>`).join('')}<tr><td>예매수수료 <small>연습용 · 1매당 1,000원</small></td><td>${state.seats.length}매</td><td>${money(bookingFee())}</td></tr></tbody><tfoot><tr><th scope="row">총 결제 금액</th><td>${state.seats.length}매</td><td>${money(totalPrice())}</td></tr></tfoot></table></div>`)}${panel('예매자 정보','개인정보를 입력하지 않는 체험용 샘플 정보입니다.',`<div class="info-grid"><div class="info-field"><span>이름</span><div class="info-value">체험 사용자</div></div><div class="info-field"><span>휴대전화</span><div class="info-value">010-0000-0000</div></div><div class="info-field"><span>이메일</span><div class="info-value">rehearsal@example.com</div></div></div>`)}<div class="bottom-actions"><button class="btn btn-secondary" data-action="back-seats">이전</button><button class="btn btn-primary" data-action="payment">모의결제로 이동 <span aria-hidden="true">→</span></button></div></div>${summary()}</div>`;}
function paymentOptions() {
  return {amount:totalPrice(),ticketAmount:ticketPrice(),fee:bookingFee(),eventTitle:state.event.title,
    session:state.event.sessions[state.session],venue:state.event.place,holdUntil:state.holdUntil,seats:state.seats.map(seatLabel),initialMethod:state.payment};
}
function paymentPage(){return `<div class="booking-layout"><div class="booking-main">${holdBanner()}<div id="payment-root">${window.MatchaPayment.render(paymentOptions())}</div><div class="bottom-actions"><button class="btn btn-secondary" data-action="back-review">예매정보로 돌아가기</button></div></div>${summary()}</div>`;}
function destroyPayment(){paymentGeneration++;paymentController?.destroy();paymentController=null;}
function resetCheckout(){state.legacyComplete=false;state.holdUntil=0;state.receipt=null;state.paymentConfirmed=false;}
function holdBanner(){return state.holdUntil?`<div class="hold-banner"><div><strong>선택 좌석 확보 중</strong><span>시간 안에 결제를 완료해 주세요.</span></div><time id="hold-clock" aria-label="좌석 확보 남은 시간">${holdTime()}</time></div>`:'';}
function holdTime(){const seconds=Math.max(0,Math.ceil((state.holdUntil-Date.now())/1000));return `${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`;}
function expireCheckout(){destroyPayment();state.seats=[];resetCheckout();changePage('seats');toast('좌석 확보 시간이 끝났어요. 좌석을 다시 선택해 주세요.');}
function startHoldTimer(){
  const update=()=>{
    if(!['seats','review','payment'].includes(state.page)||!state.holdUntil)return;
    if(Date.now()>=state.holdUntil){expireCheckout();return;}
    const node=document.querySelector('#hold-clock');
    if(node){node.textContent=holdTime();node.closest('.hold-banner').classList.toggle('is-urgent',state.holdUntil-Date.now()<60000);}
  };
  update();
  if(state.holdUntil)stageTimer=window.setInterval(update,250);
}
function orderSignature(){return [state.event.id,state.session,state.seats.map(s=>s.key).join(','),totalPrice()].join('|');}
function mountPayment(){
  const signature=orderSignature(),generation=paymentGeneration;
  paymentController=window.MatchaPayment.mount(document.querySelector('#payment-root'),{
    ...paymentOptions(),
    onMethodChange(method){if(['card','easy'].includes(method)){state.payment=method;persistSession();}},
    onComplete(receipt){
      if(generation!==paymentGeneration||state.page!=='payment'||!state.seats.length||signature!==orderSignature())return;
      if(!state.holdUntil||Date.now()>=state.holdUntil){expireCheckout();return;}
      if(receipt.amount!==totalPrice()||!['card','easy'].includes(receipt.method))return;
      state.receipt=receipt;state.payment=receipt.method;state.paymentConfirmed=true;state.completeTime=Date.now();changePage('complete');
    }
  });
}
function completePage(){const e=state.event;const elapsed=Math.max(1,Math.round((state.completeTime-state.startTime)/1000));const duration=elapsed>=60?`${Math.floor(elapsed/60)}분 ${elapsed%60}초`:`${elapsed}초`;return `<section class="completion panel"><div class="success-icon" aria-hidden="true">✓</div><span class="state-tag">연습 완료</span><h2 class="completion-title">내 자리 찾기, 성공했어요!</h2><p>대기부터 모의결제까지 모두 경험했어요.</p><div class="completion-code">체험 번호 <strong>MP-${String(state.completeTime).slice(-6)}</strong></div><div class="completion-summary"><div class="completion-event">${poster(e,'summary-poster')}<div><span class="event-type">${e.type}</span><h3>${e.title}</h3><p>${e.sessions[state.session]}</p><p>${e.place}</p></div></div><dl><div><dt>선택 좌석</dt><dd>${state.seats.map(seat=>`<span>${seatLabel(seat)}</span>`).join('')}</dd></div><div><dt>모의결제</dt><dd>${money(totalPrice())} · ${escapeHTML(state.receipt?.provider||(state.payment==='card'?'테스트 카드':'간편결제 체험'))}</dd></div><div><dt>연습 소요시간</dt><dd>${duration}</dd></div><div><dt>연습 방식</dt><dd>${state.mode==='guide'?'안내형 연습':'실전형 연습'}</dd></div></dl></div>${state.receipt?window.MatchaPayment.receiptHTML(state.receipt):''}<div class="completion-actions"><button class="btn btn-secondary" data-action="home">다른 체험 보기</button><button class="btn btn-primary" data-action="retry">한 번 더 연습하기 <span aria-hidden="true">↻</span></button></div><p class="completion-note">실제 티켓이 발급되지 않으며, 결제 금액도 청구되지 않았습니다.</p></section>`;}
function renderVenueGallery(events){
  const entries=events.filter(e=>window.MatchaVenuePhotos?.[e.venueId==='gocheok-concert'?'gocheok':e.venueId]?.photos?.length);
  if(!entries.length)return '';
  return `<section class="venue-discovery" aria-labelledby="venue-discovery-title"><div class="section-head"><div><p class="eyebrow">EXPLORE YOUR VIEW</p><h2 id="venue-discovery-title">예매 전에, 공연장부터 둘러봐요.</h2></div><span>파노라마 체험 · 실제 사진 · 3D 탐색</span></div><div class="venue-discovery-grid">${entries.map(e=>{const photo=window.MatchaVenuePhotos[e.venueId==='gocheok-concert'?'gocheok':e.venueId].photos[0];return `<article class="venue-discovery-card"><button type="button" data-action="venue-explore" data-venue="${e.venueId}" aria-label="${e.place} ${e.venueId==='gocheok-concert'?'콘서트 3D 시야 비교':'내부 전경 둘러보기'}"><div class="venue-discovery-image"><img src="${e.venueId==='gocheok-concert'?'concert-preview.jpg?v=realism-8':escapeHTML(photo.thumbnail||photo.src)}" alt="${escapeHTML(e.place)} ${e.venueId==='gocheok-concert'?'콘서트 3D 미리보기':'실제 내부 전경'}" loading="lazy" decoding="async"><span>${e.venueId==='gocheok-concert'?'콘서트 3D 미리보기':'실제 내부 사진'}</span><b aria-hidden="true">↗</b></div><div class="venue-discovery-copy"><h3>${e.place}${e.venueId==='gocheok-concert'?' · 콘서트':e.venueId==='gocheok'?' · 야구':''}</h3><p>${e.venueId==='gocheok-concert'?'무대 구성과 좌석별 시야 가림 비교':'파노라마로 내부 공간 둘러보기'}</p></div></button><small class="venue-discovery-credit">${e.venueId==='gocheok-concert'?'공개 공연 자료를 참고한 3D 시뮬레이션':`<a href="${escapeHTML(photo.sourceUrl)}" target="_blank" rel="noopener noreferrer">${escapeHTML(photo.credit)}</a> · <a href="${escapeHTML(photo.licenseUrl)}" target="_blank" rel="noopener noreferrer">${escapeHTML(photo.license)}</a>`}</small></article>`;}).join('')}</div></section>`;
}
function renderVenueTeaser(id){
  const photo=window.MatchaVenuePhotos?.[id==='gocheok-concert'?'gocheok':id]?.photos?.[0];
  if(!photo)return '';
  return `<div class="venue-photo-teaser"><img src="${escapeHTML(photo.thumbnail||photo.src)}" alt="공연장 실제 내부 참고 사진" loading="lazy" decoding="async"><div class="venue-teaser-copy"><span>SEAT VIEW EXPLORER</span><strong>내 자리에서 어떻게 보일까?</strong><p>실내 사진을 살펴보고, 구역별 3D 시야를 비교해요.</p><div><button type="button" data-action="seat-view" data-mode="panorama">파노라마 체험 ↗</button><button type="button" data-action="seat-view" data-mode="photo">실제 사진 보기</button><button type="button" data-action="seat-view" data-mode="seat">3D 시야 탐색 ↗</button></div></div></div><p class="venue-teaser-credit"><a href="${escapeHTML(photo.sourceUrl)}" target="_blank" rel="noopener noreferrer">${escapeHTML(photo.credit)}</a> · <a href="${escapeHTML(photo.licenseUrl)}" target="_blank" rel="noopener noreferrer">${escapeHTML(photo.license)}</a></p>`;
}
function openVenueExplorer(venueId){
  const venue=window.MatchaVenues.get(venueId),zone=venue.zones[0];
  window.MatchaSeatView.open({venueId:venue.id,hasBookedSeat:false,mode:venueId==='gocheok-concert'?'seat':window.MatchaVenuePhotos?.[venueId]?.panorama?'panorama':'photo',zoneId:zone.id,zoneLabel:zone.name,row:'C',number:5,tier:zone.tier,side:zone.side});
}
function venueOverview(){return window.MatchaVenues.renderOverview(state.event.venueId,state.event.zones[state.zone].id);}
function openSeatView(key,mode='seat'){
  if(state.page!=='detail')return;
  const e=state.event;
  const seat=key?state.seats.find(s=>s.key===key):state.seats.filter(s=>s.key.startsWith(e.zones[state.zone].id+':')).at(-1);
  const zone=seat?e.zones.find(z=>z.id===seat.key.split(':')[0]):e.zones[state.zone];
  window.MatchaSeatView.open({mode,hasBookedSeat:!!seat,venueId:e.venueId,zoneId:zone.id,zoneLabel:zone.name,row:seat?seat.row:'C',number:seat?seat.number:Math.ceil(e.cols/2),tier:zone.tier,side:zone.side});
}
function syncCommunity(){
  if(document.querySelector('.community-shell').hidden)return;
  const room=state.event?.venueId||communityRoom||'yes24';
  if(!window.MatchaCommunity)return;
  if(!communityMounted){window.MatchaCommunity.mount(document.querySelector('#community-root'),{room});communityMounted=true;}
  else if(communityRoom!==room||(state.page==='detail'&&state.detailTab==='community'))window.MatchaCommunity.setRoom(room);
  communityRoom=room;
}
function render(keepScroll=false){closeBookingSheet();destroyPayment();document.body.classList.toggle('is-event-detail',state.page==='detail');document.querySelector('.community-shell').hidden=!(state.page==='home'||(state.page==='detail'&&state.detailTab==='community'));document.querySelector('.category-community').hidden=state.page!=='home';const focused=keepScroll&&app.contains(document.activeElement)?document.activeElement:null;const focusData=focused?.dataset.action?Object.entries(focused.dataset):null;clearStageTimer();ensureCompetitionStarted();document.querySelectorAll('[data-category]').forEach(button=>button.classList.toggle('active',button.dataset.category===(state.page==='home'?state.category:(state.event?.category||state.event?.id))));if(state.page==='home'){app.innerHTML=renderHome();document.title='matchapizza | 티켓팅 리허설';}else{const pages={detail:detailPage,opening:openingPage,waiting:waitingPage,seats:seatsPage,review:reviewPage,payment:paymentPage,complete:completePage};app.innerHTML=(state.page==='detail'?'':flowHeader()+practiceGuide())+pages[state.page]();document.title=`${state.event.title} | matchapizza`;} if(!keepScroll){window.scrollTo({top:0,behavior:'instant'});app.focus({preventScroll:true});} if(focusData){const candidate=[...app.querySelectorAll('[data-action]')].find(node=>focusData.every(([key,value])=>node.dataset[key]===value));candidate?.focus({preventScroll:true});}if(state.page==='opening')startOpeningTimer();if(state.page==='waiting')startWaitingTimer();if(['seats','review','payment'].includes(state.page)&&state.holdUntil)startHoldTimer();if(state.page==='payment')mountPayment();if(state.page==='seats')startCompetitionTimer();persistSession();syncCommunity();}
function changePage(page){state.page=page;render();}
function selectEvent(id){state.detailTab='info';state.event=eventById(id);state.session=0;state.mode='guide';state.prepared=false;state.zone=0;state.seats=[];state.payment='card';state.paymentConfirmed=false;resetTiming();changePage('detail');}
function resetTiming(){resetCheckout();state.openAt=0;state.queueEndsAt=0;state.startTime=0;state.completeTime=null;state.seconds=10;state.queueRemaining=12;state.competitionStartedAt=0;}
function begin(){if(!state.prepared)return;resetCheckout();state.competitionStartedAt=0;state.seats=[];state.paymentConfirmed=false;state.startTime=Date.now();state.openAt=Math.ceil((state.startTime+OPEN_DELAY)/1000)*1000;state.queueEndsAt=0;state.completeTime=null;state.seconds=Math.ceil((state.openAt-state.startTime)/1000);if(!state.historyEntry){history.pushState({rehearsal:true},'',location.pathname+location.search);state.historyEntry=true;}changePage('opening');}
function beginWaiting(){state.queueRemaining=12;state.queueEndsAt=Date.now()+QUEUE_DELAY;changePage('waiting');}
function refreshOpening(){
  if(state.page!=='opening')return;
  if(persistSession()){window.location.reload();return;}
  // If storage is blocked, preserve this tab's progress and still allow the practice to continue.
  if(Date.now()>=state.openAt){beginWaiting();toast('브라우저 저장을 사용할 수 없어 화면 안에서 입장했어요.');}
  else {render(true);toast('아직 오픈 전이에요. 브라우저 저장이 제한되어 화면 안에서 새로 확인했어요.');}
}
function startOpeningTimer(){
  const update=()=>{
    state.seconds=Math.max(0,Math.ceil((state.openAt-Date.now())/1000));
    const opened=state.seconds===0;
    document.querySelector('#countdown').textContent=state.seconds;
    document.querySelector('#opening-status').textContent=opened?'오픈 완료':'오픈 예정';
    document.querySelector('.ready-card').classList.toggle('is-open',opened);
    document.querySelector('#opening-instruction').textContent=opened?'예매가 열렸어요. 새로고침을 눌러 입장하세요.':'시계가 오픈 시각이 되면 새로고침을 눌러 주세요.';
    if(opened)clearStageTimer();
  };
  update();
  if(state.seconds>0)stageTimer=window.setInterval(update,250);
}
function startWaitingTimer(){
  const update=()=>{
    state.queueRemaining=Math.max(0,Math.ceil((state.queueEndsAt-Date.now())/1000));
    if(dialog.open)return;
    if(state.queueRemaining<=0){changePage('seats');toast('입장했어요. 원하는 좌석을 골라보세요.');return;}
    const remaining=state.queueRemaining;
    document.querySelector('#queue-number').textContent=Math.max(1,Math.round(126*(remaining/12)**1.5));
    document.querySelector('#queue-estimate').textContent=remaining<=2?'곧 입장해요':`약 ${Math.max(1,remaining-3)}–${remaining+3}초`;
    document.querySelector('#queue-stage').textContent=remaining<=3?'곧 좌석 선택 입장':remaining<=8?'입장 순서 확인 중':'대기열 접속 완료';
    document.querySelector('#queue-fill').style.width=`${100-remaining/12*100}%`;
  };
  update();
  if(state.page==='waiting')stageTimer=window.setInterval(update,250);
}
function toggleSeat(row,number){if(state.page!=='seats'||!Number.isInteger(number)||number<1||number>state.event.cols||!/[A-Z]/.test(row)||row.length!==1||row.charCodeAt(0)-65<0||row.charCodeAt(0)-65>=state.event.rows)return;const z=state.event.zones[state.zone],key=`${z.id}:${row}:${number}`,index=state.seats.findIndex(s=>s.key===key);if(index>=0){state.seats.splice(index,1);resetCheckout();}else{if(window.MatchaCompetition.initialTaken(state.event,state.zone,row.charCodeAt(0)-65,number-1)||competitionSnapshot().sold.has(key)){syncCompetitionUI();toast('다른 관객이 먼저 선택한 좌석이에요. 다른 자리를 골라 주세요.');return;}if(state.seats.length>=2){toast('좌석은 최대 2석까지 선택할 수 있어요.');return;}resetCheckout();state.seats.push({key,zoneName:z.name,grade:z.grade,row,number,price:z.price});}render(true);const target=app.querySelector(`[data-action="seat"][data-row="${row}"][data-number="${number}"]`);target?.focus({preventScroll:true});}
app.addEventListener('click',event=>{const button=event.target.closest('[data-action]');if(!button||button.disabled)return;const action=button.dataset.action;switch(action){case 'event':selectEvent(button.dataset.event);break;case 'detail-tab':setDetailTab(button.dataset.tab);break;case 'detail-book':openBookingSheet();break;case 'detail-search':goHome();document.querySelector('#search-input').focus();break;case 'home':requestExit(()=>goHome());break;case 'clear-search':state.search='';state.category='all';document.querySelector('#search-input').value='';render();break;case 'session':state.session=Number(button.dataset.index);render(true);break;case 'mode':state.mode=button.dataset.mode;render(true);break;case 'begin':begin();break;case 'refresh-opening':refreshOpening();break;case 'skip-waiting':if(state.mode==='guide')changePage('seats');break;case 'back-detail':requestExit(()=>{state.seats=[];state.paymentConfirmed=false;resetTiming();changePage('detail');});break;case 'seat-view':openSeatView(button.dataset.key,button.dataset.mode||'seat');break;case 'venue-explore':openVenueExplorer(button.dataset.venue);break;case 'venue-zone':{const i=state.event.zones.findIndex(z=>z.id===button.dataset.zone);if(i>=0){state.zone=i;render(true);}}break;case 'zone':state.zone=Number(button.dataset.index);render(true);break;case 'seat':toggleSeat(button.dataset.row,Number(button.dataset.number));break;case 'remove-seat':resetCheckout();state.seats=state.seats.filter(s=>s.key!==button.dataset.key);render(true);break;case 'clear-seats':resetCheckout();state.seats=[];render(true);break;case 'review':if(state.seats.length){if(state.holdUntil&&Date.now()>=state.holdUntil){expireCheckout();break;}if(!state.holdUntil)state.holdUntil=Date.now()+HOLD_DURATION;changePage('review');}break;case 'back-seats':changePage('seats');break;case 'payment':if(state.seats.length){if(!state.holdUntil||Date.now()>=state.holdUntil){expireCheckout();break;}changePage('payment');}break;case 'back-review':changePage('review');break;case 'retry':state.detailTab='info';state.seats=[];state.paymentConfirmed=false;state.prepared=false;state.zone=0;resetTiming();changePage('detail');break;}});

app.addEventListener('keydown',event=>{
  const tab=event.target.closest('[role="tab"][data-action="detail-tab"]');
  if(!tab||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
  event.preventDefault();const tabs=['info','venue','view','community'],index=tabs.indexOf(tab.dataset.tab);
  setDetailTab(event.key==='Home'?tabs[0]:event.key==='End'?tabs[3]:tabs[(index+(event.key==='ArrowRight'?1:3))%4]);
});
const restoredNotice=restoreSession();
history.replaceState({rehearsal:state.historyEntry},'',location.pathname+location.search);
render();
if(restoredNotice)toast(restoredNotice);
