/* Shared, blocking entry cue for solo and online play. */
(() => {
  'use strict';
  let cancel = null;
  window.stopSpidermanEntry = () => { if (cancel) cancel(); };
  window.playSpidermanEntry = (done) => {
    window.stopSpidermanEntry();
    const overlay = document.createElement('div');
    overlay.id = 'spidermanEntryOverlay';
    overlay.setAttribute('role', 'status');
    overlay.setAttribute('aria-label', 'スパイダーマンが数字7に蜘蛛の糸を放つ');
    overlay.style.cssText = 'position:fixed;inset:0;z-index:999999;pointer-events:auto;display:flex;align-items:center;justify-content:center;background:radial-gradient(ellipse,rgba(9,25,53,.76),transparent 75%);';
    overlay.innerHTML = `<style>
#spidermanEntryOverlay svg{width:100%;max-height:85vh;overflow:visible;animation:spiderScene 3.6s both}
#spidermanEntryOverlay .hero{animation:spiderArrive .65s cubic-bezier(.2,.8,.2,1) both}
#spidermanEntryOverlay .seven{transform-origin:700px 300px;animation:spiderSeven 3.6s both}
#spidermanEntryOverlay .thread{stroke-dasharray:400;stroke-dashoffset:400;filter:drop-shadow(0 0 5px white);animation:spiderThread .09s .65s linear forwards}
#spidermanEntryOverlay .web{transform-origin:700px 290px;animation:spiderWeb .16s .74s both}
#spidermanEntryOverlay .arm{transform-origin:290px 270px;animation:spiderArm .12s .53s both}
@keyframes spiderScene{0%{opacity:0}10%,87%{opacity:1}100%{opacity:0}}
@keyframes spiderArrive{from{transform:translate(-280px,-100px) rotate(-18deg);opacity:0}to{transform:translate(0,0);opacity:1}}
@keyframes spiderThread{to{stroke-dashoffset:0}}
@keyframes spiderWeb{from{opacity:0;transform:scale(.1)}to{opacity:1;transform:scale(1)}}
@keyframes spiderArm{from{transform:rotate(22deg)}to{transform:rotate(0)}}
@keyframes spiderSeven{0%{opacity:0;transform:scale(.5)}18%,20%{opacity:1;transform:scale(1)}22%{transform:translateX(28px) rotate(14deg) scale(1.15)}25%{transform:translateX(-15px) rotate(-9deg)}29%{transform:translateX(8px) rotate(5deg)}34%,100%{opacity:1;transform:translateX(0) rotate(-4deg)}}
#spidermanEntryOverlay .impact{transform-origin:700px 290px;animation:spiderImpact .4s .74s both}
@keyframes spiderImpact{0%{opacity:0;transform:scale(.15)}10%{opacity:1}100%{opacity:0;transform:scale(2.5)}}
</style><svg viewBox="0 0 1000 600" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
<defs><radialGradient id="spiderGlow"><stop stop-color="#63c9ff" stop-opacity=".5"/><stop offset="1" stop-color="#63c9ff" stop-opacity="0"/></radialGradient></defs>
<ellipse cx="700" cy="300" rx="225" ry="230" fill="url(#spiderGlow)"/>
<g class="seven"><text x="700" y="405" text-anchor="middle" font-family="Arial,sans-serif" font-size="310" font-weight="900" fill="#ffe369" stroke="#823b19" stroke-width="7" paint-order="stroke">7</text></g>
<g class="hero" stroke="#181c2b" stroke-width="4" stroke-linejoin="round">
<defs><linearGradient id="spiderGlove" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ff6570"/><stop offset=".45" stop-color="#d71935"/><stop offset="1" stop-color="#700c24"/></linearGradient></defs>
<g class="arm">
<path d="M-30 390L280 272 329 248 360 226 389 223 409 234 442 214Q455 207 461 217Q465 226 452 235L422 259 449 249 472 226Q482 218 489 227Q494 235 483 246L460 272 432 287 420 311 392 327 350 324 310 319-30 478Z" fill="url(#spiderGlove)"/>
<path d="M358 230L386 258 413 267 424 284Q427 297 415 301L390 287 375 270M349 248L370 279 394 291 401 308Q399 321 386 314L362 301 338 276" fill="url(#spiderGlove)"/>
<path d="M-10 417L315 291M40 367L64 445M102 344L125 422M165 320L189 398M227 297L251 375M282 273L305 351M321 254L341 321M72 358Q92 387 123 339M135 334Q154 362 185 315M198 311Q218 337 248 292M260 287Q280 315 310 267M325 251Q346 270 363 228" fill="none" stroke="#391323" stroke-width="2"/>
<path d="M-10 402L280 289" stroke="#ffb4b5" stroke-opacity=".5" stroke-width="5" fill="none"/>
</g></g>
<path class="thread" d="M430 280Q555 251 700 290M430 283Q584 305 700 290" fill="none" stroke="white" stroke-width="9"/>
<g class="impact" fill="none" stroke="white"><circle cx="700" cy="290" r="65" stroke-width="10"/><path d="M700 195V130M700 385V450M605 290H540M795 290H860M633 223L585 175M767 357L815 405M767 223L815 175M633 357L585 405" stroke-width="8"/></g><g class="web" fill="none" stroke="#fff" stroke-width="3">
<path d="M700 150V430M560 290H840M598 188L802 392M598 392L802 188M646 161L754 419M571 236L829 344M571 344L829 236M646 419L754 161"/>
<path d="M700 177Q723 210 780 210Q780 267 813 290Q780 313 780 370Q723 370 700 403Q677 370 620 370Q620 313 587 290Q620 267 620 210Q677 210 700 177ZM700 215Q717 237 753 237Q753 274 775 290Q753 306 753 343Q717 343 700 365Q683 343 647 343Q647 306 625 290Q647 274 647 237Q683 237 700 215ZM700 253L726 264 737 290 726 316 700 327 674 316 663 290 674 264Z"/>
</g></svg>`;
    document.body.appendChild(overlay);
    const sound = new Audio('./effects4/spiderman-entry.mp3');
    sound.preload = 'auto';
    sound.volume = 1;
    let finished = false;
    const cleanup = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      sound.pause();
      overlay.remove();
      if (cancel === cleanup) cancel = null;
    };
    const timer = setTimeout(() => { if(finished)return; cleanup(); if(done)done(); }, 3800);
    cancel = cleanup;
    try { sound.play()?.catch(() => {}); } catch (_) {}
  };
})();
