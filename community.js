/* Public Q&A board. Demo data is isolated in memory and never sent to the API. */
(function () {
  'use strict';
  const API = 'https://matchapizza-community.syc123400.chatgpt.site/api/board';
  const ROOMS = { yes24:'YES24 LIVE HALL', gocheok:'고척돔 야구', 'gocheok-concert':'고척돔 콘서트', worldcup:'서울월드컵경기장' };
  const CATEGORIES = { seat:'좌석 선택', view:'시야·무대', ticketing:'예매 방법', general:'자유 질문' };
  const KEY = 'matchapizza.board.profile.v1';
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  let saved={};try {saved=JSON.parse(localStorage.getItem(KEY)||'{}')||{};}catch (_){}
  const uuid=()=>crypto.randomUUID?crypto.randomUUID():'10000000-1000-4000-8000-100000000000'.replace(/[018]/g,c=>(Number(c)^crypto.getRandomValues(new Uint8Array(1))[0]&15>>Number(c)/4).toString(16));
  const cut=(v,n)=>Array.from(String(v||'')).slice(0,n).join('');
  const profile={clientId:UUID.test(saved.clientId||'')?saved.clientId:uuid(),nickname:cut(saved.nickname||'관객',12),tokens:saved.tokens&&typeof saved.tokens==='object'&&!Array.isArray(saved.tokens)?saved.tokens:{}};
  let active=null, sequence=0, cooldownUntil=0;
  const demoRooms={},demoOwned={};
  function persist(){try{localStorage.setItem(KEY,JSON.stringify(profile));}catch(_){}}
  function node(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
  function button(cls,text,fn){const n=node('button',cls,text);n.type='button';if(fn)n.addEventListener('click',fn);return n;}
  function current(ctx){return active===ctx&&ctx.container.isConnected;}
  function demoEnabled(options){return options.demo===true||new URLSearchParams(location.search).get('demo')==='1';}
  function time(value){const date=new Date(value);return Number.isNaN(date.getTime())?'':date.toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});}
  function owned(ctx,id){return ctx.demo?!!ctx.demoOwned[id]:!!profile.tokens[id];}
  function demoData(room){
    if(demoRooms[room])return demoRooms[room];
    const now=Date.now();
    const concert=room==='gocheok-concert';
    const examples=[
      [concert?'FLOOR-L 쪽 스피커 가림이 있나요?':'무대 옆 구역은 시야가 어떻게 다른가요?','view','정면 구역과 좌측 구역 사이에서 고민 중이에요. 돌출 무대가 있을 때 멤버가 잘 보이는지 비교하고 싶어요.','송이'],
      ['실전형에서 선택하려던 좌석이 사라졌어요','ticketing','좌석을 고르는 동안 잔여석이 줄어들던데, 다른 구역으로 바로 옮겨도 되나요?','첫티켓팅'],
      ['2순위 좌석은 어떤 기준으로 정하세요?','seat','중앙 구역을 못 잡으면 가까운 측면과 먼 정면 중 어느 쪽을 먼저 보시나요?','자리찾는중'],
      ['모의결제까지 미리 연습할 수 있나요?','ticketing','결제 인증 화면에서 당황하지 않도록 전체 과정을 한 번 연습하고 싶어요.','연습생'],
      ['같은 공연장이라도 무대 모양이 달라지나요?','view','일자형 무대와 돌출형 무대를 바꿔 보니 좌석별 시야가 달라 보여요. 공연별로 무엇을 확인하면 좋을까요?','파란시간']
    ];
    const posts=examples.map((x,i)=>({id:'demo-'+room+'-'+i,room,title:x[0],category:x[1],body:x[2],nickname:x[3],createdAt:new Date(now-(i+1)*8*60000).toISOString(),replyCount:0}));
    const replies={};
    replies[posts[0].id]=[{id:'demo-reply-'+room,parentId:posts[0].id,room,nickname:'시야탐험가',body:'시연 모형에서는 좌측 스피커가 무대 일부를 가려요. 3D뷰에서 정면·좌측 구역을 바꾸고 장비 표시를 비교해 보세요. 실제 공연의 설치 위치는 해당 공연 안내를 확인해야 해요.',createdAt:new Date(now-5*60000).toISOString()}];
    posts[0].replyCount=1;
    return demoRooms[room]={posts,replies};
  }
  function showError(ctx,message){if(!current(ctx))return;ctx.error.textContent=message;ctx.error.hidden=!message;}
  function announce(ctx,message){if(current(ctx))ctx.status.textContent=message;}
  async function request(ctx,method,body,query={}){
    if(ctx.demo)throw new Error('시연 모드에서는 서버 요청을 사용하지 않습니다.');
    const controller=new AbortController();if(method==='GET')ctx.controllers.add(controller);
    const timer=setTimeout(()=>controller.abort(),10000);
    try{
      const params=new URLSearchParams({room:ctx.room,...query});
      const response=await fetch(API+(method==='GET'?'?'+params.toString():''),{method,mode:'cors',credentials:'omit',cache:'no-store',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,signal:controller.signal});
      const result=await response.json();
      if(!response.ok){const error=new Error(result.error||'요청을 처리하지 못했어요.');error.status=response.status;error.retryAfter=Number(result.retryAfter||response.headers.get('Retry-After')||3);throw error;}
      return result;
    }finally{clearTimeout(timer);ctx.controllers.delete(controller);}
  }
  function validPost(p){return p&&typeof p.id==='string'&&typeof p.title==='string'&&typeof p.body==='string'&&typeof p.nickname==='string'&&typeof p.createdAt==='string'&&CATEGORIES[p.category];}
  function validReply(r){return r&&typeof r.id==='string'&&typeof r.body==='string'&&typeof r.nickname==='string'&&typeof r.createdAt==='string';}
  function meta(ctx,item){const n=node('div','mq-meta');n.append(node('span','mq-author',item.nickname));if(owned(ctx,item.id))n.append(node('span','mq-own','내 글'));const t=node('time','',time(item.createdAt));t.dateTime=item.createdAt;n.append(t);return n;}
  function empty(title,detail){const n=node('div','mq-empty');n.append(node('strong','',title),node('p','',detail));return n;}
  function focusHeading(ctx){ctx.content.querySelector('h3')?.focus({preventScroll:true});}
  async function loadList(ctx){
    if(!current(ctx))return;
    const read=++ctx.read;ctx.page='list';ctx.post=null;ctx.content.replaceChildren(empty('질문을 불러오고 있어요','공연장별 게시글을 확인하고 있어요.'));showError(ctx,'');announce(ctx,ctx.demo?'시연 데이터':'불러오는 중');
    try{
      let posts;
      if(ctx.demo){posts=demoData(ctx.room).posts.filter(p=>(!ctx.category||p.category===ctx.category)&&(!ctx.query||(p.title+' '+p.body).toLowerCase().includes(ctx.query.toLowerCase())));}
      else{const result=await request(ctx,'GET',undefined,{q:ctx.query,category:ctx.category});if(!Array.isArray(result.posts))throw new Error('잘못된 응답입니다.');posts=result.posts.filter(validPost);}
      if(!current(ctx)||read!==ctx.read)return;
      ctx.posts=posts;drawList(ctx);announce(ctx,ctx.demo?'시연 데이터':'게시글 불러옴');
    }catch(error){if(!current(ctx)||read!==ctx.read)return;ctx.content.replaceChildren(empty('게시판에 연결하지 못했어요','새로고침을 눌러 다시 확인해 주세요.'));announce(ctx,'연결 확인 필요');showError(ctx,error.status?error.message:'연결을 확인한 뒤 다시 시도해 주세요.');}
  }
  function drawList(ctx){
    ctx.content.replaceChildren();
    const line=node('div','mq-list-heading');line.append(node('h3','',ctx.category?CATEGORIES[ctx.category]:'전체 질문'),node('span','mq-result-count',ctx.posts.length+'개 표시'));ctx.content.append(line);
    if(!ctx.posts.length){ctx.content.append(empty(ctx.query?'검색 결과가 없어요':'첫 질문을 남겨보세요',ctx.query?'다른 키워드로 검색해 보세요.':'좌석 고민과 예매 방법을 질문할 수 있어요.'));return;}
    const list=node('div','mq-post-list');
    ctx.posts.forEach(p=>{
      const row=button('mq-post',undefined,()=>openPost(ctx,p.id));row.dataset.postId=p.id;
      const content=node('div','mq-post-copy');const tag=node('span','mq-tag',CATEGORIES[p.category]);content.append(tag,node('strong','mq-post-title',p.title),node('p','mq-post-preview',p.body),meta(ctx,p));
      const replies=node('span','mq-answer-count');replies.append(node('strong','',String(Number(p.replyCount)||0)),node('span','','답변'));row.append(content,replies);list.append(row);
    });ctx.content.append(list);
  }
  async function openPost(ctx,id){
    const read=++ctx.read;ctx.page='detail';ctx.selectedId=id;showError(ctx,'');ctx.content.replaceChildren(empty('게시글을 불러오는 중이에요','질문과 답변을 확인하고 있어요.'));
    try{
      let data;
      if(ctx.demo){const d=demoData(ctx.room);data={post:d.posts.find(p=>p.id===id),replies:d.replies[id]||[]};}
      else data=await request(ctx,'GET',undefined,{id});
      if(!current(ctx)||read!==ctx.read)return;
      if(!validPost(data.post)||!Array.isArray(data.replies))throw new Error('게시글을 확인하지 못했어요.');
      ctx.post=data.post;ctx.replies=data.replies.filter(validReply);drawPost(ctx);focusHeading(ctx);announce(ctx,ctx.demo?'시연 데이터':'질문과 답변');
    }catch(error){if(!current(ctx)||read!==ctx.read)return;ctx.content.replaceChildren(empty('게시글을 열지 못했어요','삭제되었거나 연결을 확인해야 할 수 있어요.'),button('mq-secondary','목록으로',()=>loadList(ctx)));showError(ctx,error.status?error.message:'잠시 후 다시 확인해 주세요.');}
  }
  function drawPost(ctx){
    const p=ctx.post;ctx.content.replaceChildren();
    const top=node('div','mq-detail-tools');top.append(button('mq-text-button','목록으로',()=>loadList(ctx)));if(owned(ctx,p.id))top.append(button('mq-delete','내 질문 삭제',ev=>remove(ctx,p.id,true,ev.currentTarget)));ctx.content.append(top);
    const article=node('article','mq-question');article.append(node('span','mq-tag',CATEGORIES[p.category]));const title=node('h3','mq-question-title',p.title);title.tabIndex=-1;article.append(title,meta(ctx,p),node('p','mq-question-body',p.body));ctx.content.append(article);
    const replies=node('section','mq-replies');replies.setAttribute('aria-label','질문의 답변');replies.append(node('h4','mq-replies-title','답변 '+ctx.replies.length));
    if(!ctx.replies.length)replies.append(node('p','mq-no-answer','아직 답변이 없어요. 알고 있는 내용을 나눠 주세요.'));
    ctx.replies.forEach(reply=>{const row=node('article','mq-reply');const avatar=node('span','mq-avatar',cut(reply.nickname,1));avatar.setAttribute('aria-hidden','true');const copy=node('div','mq-reply-copy');const metadata=meta(ctx,reply);if(owned(ctx,reply.id))metadata.append(button('mq-delete','삭제',ev=>remove(ctx,reply.id,false,ev.currentTarget)));copy.append(metadata,node('p','mq-reply-body',reply.body));row.append(avatar,copy);replies.append(row);});ctx.content.append(replies,composer(ctx,true));
  }
  function field(labelText,control){const label=node('label','mq-field');label.append(node('span','mq-field-label',labelText),control);return label;}
  function input(cls,placeholder,max){const n=node('input',cls);n.type='text';n.placeholder=placeholder;n.maxLength=max;n.autocomplete='off';return n;}
  function composer(ctx,isReply){
    const form=node('form','mq-composer'+(isReply?' mq-reply-composer':''));
    const heading=node('h3','',isReply?'답변 남기기':'질문 작성');heading.tabIndex=-1;form.append(heading);
    const identity=node('div','mq-compose-identity');const nickname=input('mq-input','닉네임',12);nickname.value=profile.nickname;identity.append(field('닉네임',nickname));
    let title,category;
    if(!isReply){category=node('select','mq-input');Object.entries(CATEGORIES).forEach(([value,label])=>{const o=node('option','',label);o.value=value;category.append(o);});identity.append(field('분류',category));title=input('mq-input','어떤 점이 궁금한가요?',80);}
    form.append(identity);if(title)form.append(field('질문 제목',title));
    const body=node('textarea','mq-input mq-textarea');body.rows=isReply?3:5;body.maxLength=isReply?500:1000;body.placeholder=isReply?'경험이나 확인한 내용을 구체적으로 알려주세요.':'공연장, 구역, 궁금한 상황을 적어 주세요.';form.append(field(isReply?'답변 내용':'질문 내용',body));
    const tail=node('div','mq-form-tail');const notice=node('span','mq-form-note',ctx.demo?'시연용 글은 이 화면에만 저장됩니다.':'연락처·결제정보 등 개인정보는 쓰지 마세요.');const submit=button('mq-primary',isReply?'답변 등록':'질문 등록');submit.type='submit';tail.append(notice,submit);form.append(tail);
    const hint=node('p','mq-form-error');hint.setAttribute('role','alert');hint.hidden=true;form.append(hint);
    form.addEventListener('submit',async ev=>{
      ev.preventDefault();if(submit.disabled)return;
      const payload={room:ctx.room,nickname:cut(nickname.value.trim(),12),body:body.value.trim(),clientId:profile.clientId};
      if(isReply)payload.parentId=ctx.post.id;else{payload.title=title.value.trim();payload.category=category.value;}
      if(!payload.nickname||!payload.body||(!isReply&&!payload.title)){hint.textContent='닉네임과 내용을 입력해 주세요.';hint.hidden=false;return;}
      if(!ctx.demo&&Date.now()<cooldownUntil){hint.textContent='잠시 후 다시 등록해 주세요.';hint.hidden=false;return;}
      submit.disabled=true;submit.textContent='등록 중';hint.hidden=true;profile.nickname=payload.nickname;persist();
      try{
        let result;
        if(ctx.demo){
          const d=demoData(ctx.room);const item={...payload,id:uuid(),createdAt:new Date().toISOString()};delete item.clientId;
          if(isReply){(d.replies[item.parentId]||(d.replies[item.parentId]=[])).push(item);const parent=d.posts.find(x=>x.id===item.parentId);if(!parent)throw new Error('질문을 다시 열어주세요.');parent.replyCount=d.replies[item.parentId].length;result={reply:item};}
          else{item.replyCount=0;d.posts.unshift(item);d.replies[item.id]=[];result={post:item};}
          ctx.demoOwned[item.id]=true;
        }else result=await request(ctx,'POST',payload);
        const item=result.post||result.reply;if(!item||typeof item.id!=='string')throw new Error('등록 결과를 확인하지 못했어요.');
        if(!ctx.demo&&typeof result.deleteToken==='string'){profile.tokens[item.id]=result.deleteToken;persist();cooldownUntil=Date.now()+3000;}
        if(current(ctx)){await openPost(ctx,isReply?payload.parentId:item.id);announce(ctx,ctx.demo?'시연용 '+(isReply?'답변':'질문')+'이 등록됐어요.':(isReply?'답변':'질문')+'이 등록됐어요.');}
      }catch(error){if(error.status===429)cooldownUntil=Date.now()+Math.min(60,Math.max(3,error.retryAfter||3))*1000;if(current(ctx)){hint.textContent=error.status?error.message:'등록 결과를 확인하지 못했어요. 새로고침으로 확인한 뒤 다시 시도해 주세요.';hint.hidden=false;submit.disabled=false;submit.textContent=isReply?'답변 등록':'질문 등록';}}
    });return form;
  }
  function newQuestion(ctx){++ctx.read;ctx.page='write';ctx.content.replaceChildren(button('mq-text-button','목록으로',()=>loadList(ctx)),composer(ctx,false));showError(ctx,'');focusHeading(ctx);}
  async function remove(ctx,id,isPost,control){
    if(!owned(ctx,id)||control.disabled)return;
    if(!window.confirm(isPost?'내 질문과 달린 답변을 삭제할까요?':'내 답변을 삭제할까요?'))return;
    control.disabled=true;showError(ctx,'');
    try{
      if(ctx.demo){const d=demoData(ctx.room);if(isPost){d.posts=d.posts.filter(p=>p.id!==id);delete d.replies[id];}else{d.replies[ctx.post.id]=(d.replies[ctx.post.id]||[]).filter(r=>r.id!==id);const p=d.posts.find(p=>p.id===ctx.post.id);if(p)p.replyCount=d.replies[p.id].length;}delete ctx.demoOwned[id];}
      else{await request(ctx,'DELETE',{id,deleteToken:profile.tokens[id]});delete profile.tokens[id];persist();}
      if(current(ctx)){if(isPost)await loadList(ctx);else await openPost(ctx,ctx.post.id);}
    }catch(error){if(current(ctx)){control.disabled=false;showError(ctx,error.status?error.message:'삭제 결과를 확인하지 못했어요. 새로고침으로 확인해 주세요.');}}
  }
  function mount(container,options={}){
    if(typeof container==='string')container=document.querySelector(container);if(!container||!container.append)return null;
    const room=Object.hasOwn(ROOMS,options.room)?options.room:'yes24';unmount();
    const ctx={container,room,demo:demoEnabled(options),compact:!!options.compact,read:0,controllers:new Set(),page:'list',query:'',category:'',posts:[],replies:[],demoOwned,id:++sequence};active=ctx;
    const root=node('section','matcha-community mq-board');ctx.root=root;
    const head=node('header','mq-header');const titleGroup=node('div','');titleGroup.append(node('span','mq-eyebrow','TICKETING Q&A'),node('h2','mq-title','예매 Q&A 게시판'),node('p','mq-subtitle','같은 공연을 준비하는 사람들과 궁금한 점을 나눠요.'));head.append(titleGroup,button('mq-primary mq-write','질문하기',()=>newQuestion(ctx)));root.append(head);
    if(ctx.demo){const banner=node('div','mq-demo-banner');banner.append(node('strong','','시연 모드'),node('span','','예시 질문·답변입니다. 작성 내용은 공개 게시판에 올라가지 않습니다.'));root.append(banner);}
    const rooms=node('nav','mq-room-tabs');rooms.setAttribute('aria-label','공연별 게시판');Object.entries(ROOMS).forEach(([key,label])=>{const b=button('mq-room'+(key===room?' is-active':''),label,()=>setRoom(key));b.setAttribute('aria-pressed',String(key===room));rooms.append(b);});root.append(rooms);
    const tools=node('div','mq-tools');const search=node('form','mq-search');const searchInput=input('mq-search-input','질문 제목이나 내용 검색',80);searchInput.setAttribute('aria-label','게시글 검색어');const searchButton=button('mq-search-button','검색');searchButton.type='submit';search.append(searchInput,searchButton);search.addEventListener('submit',ev=>{ev.preventDefault();ctx.query=searchInput.value.trim();loadList(ctx);});tools.append(search);
    const actions=node('div','mq-status-tools');ctx.status=node('span','mq-status','');ctx.status.setAttribute('role','status');ctx.status.setAttribute('aria-live','polite');actions.append(ctx.status,button('mq-refresh','새로고침',()=>ctx.page==='detail'&&ctx.post?openPost(ctx,ctx.post.id):loadList(ctx)));tools.append(actions);root.append(tools);
    const cats=node('div','mq-categories');cats.setAttribute('aria-label','질문 분류');Object.entries({'':'전체',...CATEGORIES}).forEach(([key,label])=>{const b=button('mq-category'+(!key?' is-active':''),label,()=>{ctx.category=key;cats.querySelectorAll('button').forEach(n=>{n.classList.toggle('is-active',n===b);n.setAttribute('aria-pressed',String(n===b));});loadList(ctx);});b.setAttribute('aria-pressed',String(!key));cats.append(b);});root.append(cats);
    ctx.error=node('p','mq-error');ctx.error.setAttribute('role','alert');ctx.error.hidden=true;ctx.content=node('div','mq-content');root.append(ctx.error,ctx.content);container.append(root);loadList(ctx);return root;
  }
  function unmount(){const ctx=active;if(!ctx)return;active=null;++ctx.read;ctx.controllers.forEach(c=>c.abort());ctx.controllers.clear();ctx.root.remove();}
  function setRoom(room){if(!active||!Object.hasOwn(ROOMS,room)||active.room===room)return;return mount(active.container,{room,compact:active.compact,demo:active.demo});}
  window.MatchaCommunity=Object.freeze({mount,unmount,setRoom});
})();
