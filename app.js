(() => {
  "use strict";
  const config = window.EXAM_CONFIG;
  let questions = [];
  const state = {organization:"",personName:"",currentIndex:0,answers:{},displayChoices:{},startedAt:null,endedAt:null,remaining:0,timerId:null,submitted:false};
  const $ = id => document.getElementById(id);
  const screens = {start:$('startScreen'),test:$('testScreen'),result:$('resultScreen')};

  function showScreen(name){Object.values(screens).forEach(x=>x.classList.remove('active'));screens[name].classList.add('active');window.scrollTo({top:0,behavior:'smooth'});}
  function shuffle(arr){const a=[...arr];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
  function normalize(values){return [...values].sort((a,b)=>a.localeCompare(b,'ja'));}
  function isCorrect(q,selected){return JSON.stringify(normalize(selected||[]))===JSON.stringify(normalize(q.correct));}
  function escapeHtml(s){return String(s).replace(/[&<>'"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;"}[c]));}
  function answeredCount(){return questions.filter(q=>(state.answers[q.id]||[]).length>0).length;}
  function unansweredIndexes(){return questions.map((q,i)=>({q,i})).filter(x=>!(state.answers[x.q.id]||[]).length).map(x=>x.i);}

  async function initialize(){
    $('startTitle').textContent=config.title;$('startLevel').textContent=config.level;$('resultLevel').textContent=config.level;
    $('timeInfo').textContent=`${config.timeLimitMinutes}分`;$('passInfo').textContent=`正答率${config.passRate}％以上`;
    document.title=`${config.title} ${config.level}`;
    try{
      const response=await fetch(config.questionFile,{cache:'no-store'});
      if(!response.ok) throw new Error(`問題データを読み込めませんでした（${response.status}）`);
      questions=await response.json();
      if(!Array.isArray(questions)||questions.length===0) throw new Error('問題データが空です。');
    }catch(error){
      $('startButton').disabled=true;$('startStatus').textContent=`${error.message} GitHub Pages上で開いてください。`;$('startStatus').className='status error';
    }
  }

  function startTest(){
    const organization=$('organization').value.trim(),personName=$('personName').value.trim();
    if(!organization||!personName){$('startStatus').textContent='団体名と個人名を入力してください。';$('startStatus').className='status error';return;}
    state.organization=organization;state.personName=personName;state.currentIndex=0;state.answers={};state.displayChoices={};state.startedAt=new Date();state.endedAt=null;state.remaining=config.timeLimitMinutes*60;state.submitted=false;
    questions.forEach(q=>state.displayChoices[q.id]=shuffle(q.choices));$('startStatus').textContent='';showScreen('test');renderQuestion();updateTimer();
    state.timerId=setInterval(()=>{state.remaining--;updateTimer();if(state.remaining<=0){clearInterval(state.timerId);finishTest(true);}},1000);
  }

  function updateTimer(){const m=Math.floor(Math.max(0,state.remaining)/60),s=Math.max(0,state.remaining)%60;$('timer').textContent=`${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;$('timer').classList.toggle('warning',state.remaining<=60);}

  function renderQuestion(){
    const q=questions[state.currentIndex],selected=state.answers[q.id]||[];
    $('progress').textContent=`第${state.currentIndex+1}問／全${questions.length}問　回答済み ${answeredCount()}問`;
    $('questionText').textContent=q.question;$('multipleNote').textContent=q.multiple?'当てはまるものをすべて選択してください。':'正しいものを1つ選択してください。';
    const box=$('choices');box.className=`choices ${q.multiple?'multiple':''}`;box.innerHTML='';
    state.displayChoices[q.id].forEach(choice=>{const btn=document.createElement('button');btn.type='button';btn.className=`choice ${selected.includes(choice)?'selected':''}`;btn.innerHTML=`<span class="choice-mark">${selected.includes(choice)?'✓':''}</span><span>${escapeHtml(choice)}</span>`;btn.addEventListener('click',()=>selectChoice(q,choice));box.appendChild(btn);});
    $('prevButton').disabled=state.currentIndex===0;$('nextButton').disabled=state.currentIndex===questions.length-1;$('unansweredMessage').textContent=selected.length?'':'この問題は未回答です。';
  }

  function selectChoice(q,choice){let selected=state.answers[q.id]||[];if(q.multiple){selected=selected.includes(choice)?selected.filter(x=>x!==choice):[...selected,choice];}else selected=[choice];state.answers[q.id]=selected;renderQuestion();}
  function move(delta){state.currentIndex=Math.max(0,Math.min(questions.length-1,state.currentIndex+delta));renderQuestion();}
  function jumpTo(index){state.currentIndex=index;closeAnswerList();renderQuestion();}

  function openAnswerList(){
    const count=answeredCount(),unanswered=questions.length-count;$('answerSummary').textContent=`回答済み ${count}問／未回答 ${unanswered}問`;
    const grid=$('answerGrid');grid.innerHTML='';questions.forEach((q,index)=>{const answered=(state.answers[q.id]||[]).length>0;const btn=document.createElement('button');btn.type='button';btn.className=`answer-jump ${answered?'answered':'unanswered'} ${index===state.currentIndex?'current':''}`;btn.textContent=index+1;btn.setAttribute('aria-label',`第${index+1}問 ${answered?'回答済み':'未回答'}`);btn.addEventListener('click',()=>jumpTo(index));grid.appendChild(btn);});
    $('jumpUnansweredButton').disabled=unanswered===0;$('answerOverlay').classList.add('open');$('answerOverlay').setAttribute('aria-hidden','false');
  }
  function closeAnswerList(){$('answerOverlay').classList.remove('open');$('answerOverlay').setAttribute('aria-hidden','true');}
  function jumpFirstUnanswered(){const list=unansweredIndexes();if(list.length)jumpTo(list[0]);}

  function requestFinish(){
    closeAnswerList();const unanswered=unansweredIndexes().length;
    const message=unanswered>0?`未回答が${unanswered}問あります。このまま採点して試験を終了しますか？`:'採点して試験を終了しますか？';
    if(!confirm(message))return;finishTest(false);
  }

  function finishTest(timeUp){
    if(state.submitted)return;state.submitted=true;clearInterval(state.timerId);state.endedAt=new Date();
    const results=questions.map(q=>{const selected=state.answers[q.id]||[];return{id:q.id,answer:selected.length?selected.join('／'):'未回答',correct:isCorrect(q,selected)};});
    const score=results.filter(x=>x.correct).length;const rate=Math.round((score/questions.length)*1000)/10;const passed=rate>=config.passRate;
    Object.assign(state,{results,score,rate,judgment:passed?'合格':'不合格'});
    $('scoreText').textContent=`${score}／${questions.length}点`;$('rateText').textContent=`正答率 ${rate.toFixed(1)}％`;
    const j=$('judgmentText');j.textContent=state.judgment+(timeUp?'（時間切れ）':'');j.className=`judgment ${passed?'pass':'fail'}`;
    const body=$('summaryBody');body.innerHTML='';results.forEach((r,i)=>{const tr=document.createElement('tr');tr.innerHTML=`<td>第${i+1}問</td><td>${escapeHtml(r.answer)}</td><td class="${r.correct?'ok':'error'}">${r.correct?'○':'×'}</td>`;body.appendChild(tr);});showScreen('result');sendResult();
  }

  function formatDate(d){const p=n=>String(n).padStart(2,'0');return `${d.getFullYear()}/${p(d.getMonth()+1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;}
  function buildPayload(){return{organization:state.organization,personName:state.personName,testCode:config.testCode,level:config.level,startedAt:formatDate(state.startedAt),endedAt:formatDate(state.endedAt),durationSeconds:Math.max(0,Math.round((state.endedAt-state.startedAt)/1000)),score:state.score,total:questions.length,rate:state.rate.toFixed(1),judgment:state.judgment,answers:JSON.stringify(state.results)};}
  async function sendResult(){
    const box=$('sendState'),retry=$('retrySendButton');
    if(!config.gasWebAppUrl.startsWith('https://script.google.com/')){box.textContent='送信先URLが未設定です。config.jsを確認してください。';box.className='send-state error';retry.hidden=false;return;}
    box.textContent='結果を送信しています…';box.className='send-state';retry.hidden=true;
    try{await fetch(config.gasWebAppUrl,{method:'POST',mode:'no-cors',body:new URLSearchParams(buildPayload())});box.textContent='結果を送信しました。';box.className='send-state ok';}
    catch(e){box.textContent='送信できませんでした。通信環境を確認して、もう一度送信してください。';box.className='send-state error';retry.hidden=false;}
  }
  function restart(){state.submitted=false;state.answers={};$('organization').value='';$('personName').value='';$('sendState').textContent='';$('retrySendButton').hidden=true;showScreen('start');}

  $('startButton').addEventListener('click',startTest);$('prevButton').addEventListener('click',()=>move(-1));$('nextButton').addEventListener('click',()=>move(1));$('finishButton').addEventListener('click',requestFinish);$('answerListButton').addEventListener('click',openAnswerList);$('closeAnswerListButton').addEventListener('click',closeAnswerList);$('jumpUnansweredButton').addEventListener('click',jumpFirstUnanswered);$('drawerFinishButton').addEventListener('click',requestFinish);$('answerOverlay').addEventListener('click',e=>{if(e.target===$('answerOverlay'))closeAnswerList();});$('retrySendButton').addEventListener('click',sendResult);$('restartButton').addEventListener('click',restart);$('personName').addEventListener('keydown',e=>{if(e.key==='Enter')startTest();});document.addEventListener('keydown',e=>{if(e.key==='Escape')closeAnswerList();});
  window.addEventListener('beforeunload',e=>{if(screens.test.classList.contains('active')&&!state.submitted){e.preventDefault();e.returnValue='';}});
  initialize();
})();
