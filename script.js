 (function(){
  var $=function(id){return document.getElementById(id)};
  var video=$("video"),still=$("still"),viewer=$("viewer"),idle=$("idle"),msg=$("msg");
  var work=document.createElement("canvas"),wctx=work.getContext("2d",{willReadFrequently:true});
  var stream=null,raf=0,history=[];

  function say(t,err){msg.textContent=t||"";msg.className="msg"+(err?" err":"")}

  function kindOf(t){
    if(/^https?:\/\//i.test(t))return"Web link";
    if(/^WIFI:/i.test(t))return"Wi-Fi network";
    if(/^mailto:/i.test(t))return"Email address";
    if(/^tel:/i.test(t))return"Phone number";
    if(/^smsto?:/i.test(t))return"Text message";
    if(/^geo:/i.test(t))return"Location";
    if(/^BEGIN:VCARD/i.test(t))return"Contact card";
    return"Text";
  }

  function show(text){
    $("kind").textContent=kindOf(text);
    $("val").textContent=text;
    var open=$("openBtn");
    if(/^https?:\/\//i.test(text)){open.href=text;open.hidden=false}else{open.hidden=true;open.removeAttribute("href")}
    $("result").hidden=false;
    $("copyBtn").textContent="Copy";
    addHistory(text);
    viewer.classList.add("hit");
    say("Code found.");
  }

  function loadHistory(){try{history=JSON.parse(localStorage.getItem("qr-history")||"[]")}catch(e){history=[]}renderHistory()}
  function saveHistory(){try{localStorage.setItem("qr-history",JSON.stringify(history))}catch(e){}}
  function addHistory(t){
    history=history.filter(function(h){return h.t!==t});
    history.unshift({t:t,at:Date.now()});
    history=history.slice(0,8);saveHistory();renderHistory();
  }
  function renderHistory(){
    var ul=$("hist");ul.innerHTML="";
    $("histCard").hidden=!history.length;
    history.forEach(function(h){
      var li=document.createElement("li"),b=document.createElement("button"),tm=document.createElement("time");
      b.textContent=h.t;b.title=h.t;b.onclick=function(){stopCamera();showStillClear();show(h.t)};
      tm.textContent=new Date(h.at).toLocaleTimeString([],{hour:"numeric",minute:"2-digit"});
      li.appendChild(b);li.appendChild(tm);ul.appendChild(li);
    });
  }

  function showStillClear(){still.style.display="none"}

  function decode(canvas,ctx){
    var d=ctx.getImageData(0,0,canvas.width,canvas.height);
    return jsQR(d.data,d.width,d.height,{inversionAttempts:"attemptBoth"});
  }

  function tick(){
    if(!stream)return;
    if(video.readyState===video.HAVE_ENOUGH_DATA&&video.videoWidth){
      var s=Math.min(1,640/video.videoWidth);
      work.width=Math.round(video.videoWidth*s);work.height=Math.round(video.videoHeight*s);
      wctx.drawImage(video,0,0,work.width,work.height);
      var code=null;
      try{code=decode(work,wctx)}catch(e){}
      if(code&&code.data){stopCamera();show(code.data);return}
    }
    raf=requestAnimationFrame(tick);
  }

  function startCamera(){
    say("");viewer.classList.remove("hit");showStillClear();
    if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){say("This browser can’t open the camera. Choose an image instead.",true);return}
    navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false}).then(function(s){
      stream=s;video.srcObject=s;video.hidden=false;idle.style.display="none";
      video.play();$("camBtn").textContent="Stop camera";say("Point the camera at a QR code.");
      raf=requestAnimationFrame(tick);
    }).catch(function(){say("Camera access was blocked. Allow camera access in your browser, or choose an image instead.",true)});
  }

  function stopCamera(){
    cancelAnimationFrame(raf);
    if(stream){stream.getTracks().forEach(function(t){t.stop()});stream=null}
    video.hidden=true;video.srcObject=null;$("camBtn").textContent="Start camera";
  }

  function readImage(file){
    if(!file||!/^image\//.test(file.type)){say("That file isn’t an image.",true);return}
    stopCamera();viewer.classList.remove("hit");
    var url=URL.createObjectURL(file),img=new Image();
    img.onload=function(){
      var s=Math.min(1,1400/Math.max(img.width,img.height));
      work.width=Math.round(img.width*s);work.height=Math.round(img.height*s);
      wctx.drawImage(img,0,0,work.width,work.height);
      still.width=work.width;still.height=work.height;
      still.getContext("2d").drawImage(work,0,0);
      still.style.display="block";idle.style.display="none";
      var code=null;try{code=decode(work,wctx)}catch(e){}
      if(code&&code.data){
        var c=still.getContext("2d"),l=code.location;
        c.lineWidth=Math.max(4,work.width/120);c.strokeStyle="#2fe0bf";c.beginPath();
        c.moveTo(l.topLeftCorner.x,l.topLeftCorner.y);c.lineTo(l.topRightCorner.x,l.topRightCorner.y);
        c.lineTo(l.bottomRightCorner.x,l.bottomRightCorner.y);c.lineTo(l.bottomLeftCorner.x,l.bottomLeftCorner.y);c.closePath();c.stroke();
        show(code.data);
      }else{$("result").hidden=true;say("No QR code found in that image. Try a sharper, closer picture.",true)}
      URL.revokeObjectURL(url);
    };
    img.onerror=function(){say("That image couldn’t be opened.",true);URL.revokeObjectURL(url)};
    img.src=url;
  }

  $("camBtn").onclick=function(){stream?(stopCamera(),say("")):startCamera()};
  $("fileBtn").onclick=function(){$("file").click()};
  $("file").onchange=function(e){readImage(e.target.files[0]);e.target.value=""};
  $("copyBtn").onclick=function(){
    var t=$("val").textContent;
    function ok(){$("copyBtn").textContent="Copied"}
    if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(t).then(ok,function(){say("Copy failed. Select the text and copy it manually.",true)})}
    else{say("Copy isn’t available here. Select the text and copy it manually.",true)}
  };
  $("clearBtn").onclick=function(){history=[];saveHistory();renderHistory()};

  viewer.addEventListener("dragover",function(e){e.preventDefault();viewer.classList.add("over")});
  viewer.addEventListener("dragleave",function(){viewer.classList.remove("over")});
  viewer.addEventListener("drop",function(e){e.preventDefault();viewer.classList.remove("over");if(e.dataTransfer.files[0])readImage(e.dataTransfer.files[0])});
  document.addEventListener("paste",function(e){
    var items=(e.clipboardData&&e.clipboardData.items)||[];
    for(var i=0;i<items.length;i++){if(items[i].type.indexOf("image")===0){readImage(items[i].getAsFile());break}}
  });

  loadHistory();
})();