/* Original vector animation. The back legs, forelegs and mane move in separate phases. */
function celebrate() {
  const bits = '<i></i>'.repeat(34);
  const leg = (n, x, y, far = false) =>
    `<g transform="translate(${x} ${y})"><g class="limb limb${n}" stroke-linecap="round" stroke-linejoin="round"><path d="M0 0 Q8 14 1 21 L6 39" stroke="#283f85" stroke-width="15" fill="none"/><path d="M0 0 Q8 14 1 21 L6 39" stroke="${far ? '#c0d1ff' : '#fff'}" stroke-width="11" fill="none"/><path d="m-1 38 13-3 4 8q-6 6-15 4z" stroke="#334589" stroke-width="2" fill="${far ? '#7065d8' : '#aa87fa'}"/></g></g>`;
  pop(
    '依頼を受け付けました',
    `<div class="finale">
 <div class="confetti" aria-hidden="true">${bits}</div>
 <svg viewBox="0 0 320 235" class="pony" role="img" aria-label="駆けるユニコーン">
 <defs><linearGradient id="mane" x2=".9" y2=".65"><stop stop-color="#51c9fe"/><stop offset=".5" stop-color="#6278ff"/><stop offset="1" stop-color="#bb65ec"/></linearGradient>
 <linearGradient id="fur" x1=".4" x2=".7" y2="1"><stop stop-color="#fff"/><stop offset=".6" stop-color="#fafbff"/><stop offset="1" stop-color="#dbe2ff"/></linearGradient></defs>
 <g class="gems" fill="#f6bb38"><path d="M57 77q14-2 15-19 4 16 15 19-13 3-15 19-3-15-15-19M240 161q13-1 15-18 1 14 14 18-12 3-14 18-2-15-15-18M145 36q10-2 11-15 2 12 10 15-8 3-10 15-1-12-11-15"/></g>
 <ellipse class="ponyFloor" cx="158" cy="210" rx="95" ry="8" fill="#8095fb" opacity=".22"/>
 <g class="runCycle" stroke="#314382" stroke-width="2.7" stroke-linejoin="round" stroke-linecap="round">
 <g class="tail"><path fill="url(#mane)" d="M127 113C73 69 75 147 27 112c17 41 49 43 63 25-8 13-16 19-30 25 36 10 47-24 67-31Z"/><path d="M108 114c-24-4-25 32-61 16m54-1-10 15" stroke="#9ff3ff" stroke-width="4" fill="none"/></g>
 ${leg(1, 123, 143, true)}${leg(2, 173, 139, true)}
 <path d="M202 87Q148 107 144 75c-9 24-21 24-33 21 9 17 31 22 47 13-1 8-4 11-12 17 28 4 40-7 56-39" fill="url(#mane)"/>
 <path fill="url(#fur)" d="M213 78C216 112 200 153 175 160q-12 9-50 0c-29-6-33-43-8-54 18-8 31 1 45-1 17-4 16-25 28-37Z"/>
 ${leg(3, 117, 146)}${leg(4, 182, 141)}
 <path d="M110 139q-3 12 8 15m56-17q-2 11 7 13" stroke="#f8f9ff" stroke-width="9"/>
 <g class="nod"><path fill="url(#fur)" d="M183 93c-12-9-13-28-3-40q-3-12 0-25 17 8 19 20c19-8 43 4 47 22l13 11c16 13 1 36-15 32-15-3-16-11-34-9q-10 1-15-2"/>
 <path d="m230 51 35-41-19 53z" fill="#fcd044"/><path d="m241 40 12 2m-6-11 10 2" stroke="#b9852b"/>
 <path d="M232 54c-20-28-54 18-76-19-6 18 5 30 15 34-19-2-23 12-40 7 11 24 45 16 60 1 13-13 22-9 27-9-3-4-10-7-18-7q17-10 32-7z" fill="url(#mane)"/>
 <path d="M157 81q15-1 32-14m-23-15q7 9 28 4" stroke="#97eeff" fill="none" stroke-width="4"/>
 <ellipse cx="211" cy="90" rx="10" ry="5" fill="#ffa8c1" stroke="none"/>
 <path d="M216 80q6-11 15-2" fill="none" stroke-width="4"/>
 <path d="M244 88q5-6 11-4m-13 16q6 5 11-2" fill="none"/>
 </g><path d="M146 114q1 12 11 13-9 2-11 13-2-11-12-13 10-1 12-13Z" fill="#ffd778" stroke="#db972a" stroke-width="1.5"/>
 </g></svg><div class="scripted">Congratulation</div>
 <button class="btn text" data-action="undo">取り戻す</button></div>`,
    'celebration',
  );
  dialog.classList.add('congrat');
  // Set through CSSOM: the studio page allows no inline style attributes (CSP).
  $$('.confetti i', dialog).forEach((bit, i) => {
    bit.style.setProperty('--angle', ((i * 137.5) % 360) + 'deg');
    bit.style.setProperty('--range', 96 + ((i * 29) % 142) + 'px');
    bit.style.setProperty('--delay', ((i * 13) % 11) * 0.055 + 's');
    bit.style.setProperty('--tint', ['#3265fc', '#f3b947', '#8f6fe5', '#18b699', '#ee859d'][i % 5]);
  });
  const number = ticket.receipt;
  clearTimeout(celebration);
  celebration = setTimeout(
    () => {
      if (!dialog.open || modalKind !== 'celebration' || number !== ticket.receipt) return;
      pop(
        '受付完了',
        `<div class="afterParty"><div class="seal">${ic('circle-check', 25)}</div><h2>お疲れさまでした</h2><p>1週間以内にAIチームから連絡します。</p>${receiptBlock()}${button('close', '閉じる', 'check', 'primary')}</div>`,
        'thanks',
      );
    },
    matchMedia('(prefers-reduced-motion: reduce)').matches ? 1500 : 3800,
  );
}
