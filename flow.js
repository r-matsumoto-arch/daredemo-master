const STEPS = ['資料の登録', 'ヒアリング', '資料作成', '試作・修正', '手順', '仕上げの依頼', '受付完了'];
function mark() {
  return '<svg class="mark" width="38" height="38" viewBox="0 0 40 40" fill="none" aria-hidden="true"><path fill="#143ADE" d="M2 27 19 18.3Q20 17.8 21 18.3L38 27 21 35.8Q20 36.3 19 35.8Z"/><path d="M2 19 19 10.4Q20 9.9 21 10.4L38 19 21 27.8Q20 28.3 19 27.8Z" fill="#3459FF" stroke="white" stroke-width="1.7"/><path d="M2 11 19 2.4Q20 1.9 21 2.4L38 11 21 19.8Q20 20.3 19 19.8Z" fill="#436AFF" stroke="white" stroke-width="1.7"/></svg>';
}
function stack(selected = 1) {
  const face =
    'M-160 -7 L-14 -80 Q0 -87 14 -80 L160 -7 Q174 0 160 7 L14 80 Q0 87 -14 80 L-160 7 Q-174 0 -160 -7Z';
  const wall =
    'M-167 0 Q-167 4 -160 7 L-14 80 Q0 87 14 80 L160 7 Q167 4 167 0 L167 14 Q167 18 160 21 L14 94 Q0 101 -14 94 L-160 21 Q-167 18 -167 14Z';
  const sheen = 'M-166 0Q-166 4 -159 7 L-14 80Q0 87 14 80L159 7Q166 4 166 0';
  let defs = '<defs>';
  const g = (id, colors, angle = 'x1="0" x2="1" y1="0" y2="0"') =>
    '<linearGradient id="' +
    id +
    '" ' +
    angle +
    '>' +
    colors
      .map(
        (pair) =>
          '<stop offset="' +
          pair[0] +
          '%" stop-color="' +
          pair[1] +
          '" stop-opacity="' +
          (pair[2] ?? 1) +
          '"/>',
      )
      .join('') +
    '</linearGradient>';
  defs += g(
    'blue',
    [
      [0, '#96e7ff'],
      [13, '#639aff'],
      [42, '#386bfa'],
      [74, '#1f4cf5'],
      [91, '#0734f5'],
      [100, '#2d68ff'],
    ],
    'x1=".06" x2=".92" y1="0" y2=".85"',
  );
  defs += g('bs', [
    [0, '#0036be'],
    [1, '#2565fa'],
    [3, '#72b6ff'],
    [5, '#497fff'],
    [18, '#264dff'],
    [39, '#0037f0'],
    [47, '#172ed3'],
    [49, '#4569ff'],
    [51, '#071ab8'],
    [57, '#000ec0'],
    [79, '#0a32f2'],
    [95, '#2149fa'],
    [98, '#74aeff'],
    [100, '#003bdf'],
  ]);
  defs += g(
    'white',
    [
      [0, '#f6fbff', 0.92],
      [21, '#c8d9f2', 0.94],
      [50, '#ecf5ff', 0.92],
      [84, '#c1d5f7', 0.88],
      [100, '#fff', 0.92],
    ],
    'x1="0" y1="0" x2=".55" y2="1"',
  );
  defs += g('ws', [
    [0, '#8da6d4'],
    [1, '#dbeeff'],
    [2, '#fff'],
    [5, '#acbfe1'],
    [9, '#eef6ff'],
    [31, '#c8ddfa'],
    [46, '#f3fcff'],
    [48, '#d6e1fb'],
    [49, '#b4c7eb'],
    [50, '#fff'],
    [51, '#adc0ea'],
    [54, '#acbfe7'],
    [70, '#d0e1fc'],
    [91, '#95b0d6'],
    [96, '#e2efff'],
    [99, '#fff'],
    [100, '#91abe0'],
  ]);
  defs += g(
    'reflection',
    [
      [0, '#fff', 0],
      [33, '#fff', 0.03],
      [34, '#fff', 0.15],
      [52, '#fff', 0.02],
      [53, '#fff', 0.14],
      [62, '#fff', 0],
      [95, '#fff', 0.15],
    ],
    'x1="0" x2="1" y1=".1" y2=".37"',
  );
  defs +=
    '<filter id="baseblur" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="14"/></filter><filter id="slabblur" x="-40%" y="-50%" width="180%" height="220%"><feGaussianBlur stdDeviation="8"/></filter><pattern id="matrix" width="13" height="13" patternUnits="userSpaceOnUse" patternTransform="matrix(1 .5 -1 .5 0 0)"><circle cx="0" cy="0" r="1" fill="#fff" opacity=".75"/></pattern></defs>';
  let svg =
    '<svg class="machine" viewBox="0 0 600 514" fill="none" xmlns="http://www.w3.org/2000/svg" role="group" aria-label="工程">' +
    defs;
  svg +=
    '<g transform="translate(209 422)" opacity=".36"><path d="' +
    face +
    '" fill="#6489c8" filter="url(#baseblur)"/></g>';
  svg +=
    '<g stroke="#91a9d3" stroke-width=".85" stroke-dasharray="3 5" opacity=".75"><path d="M42 65v360M376 65v360M209 5V505"/></g>';
  let labels = '';
  for (let i = 7; i >= 1; i--) {
    const y = 98 + (i - 1) * 50,
      a = i === selected,
      cl = a ? '#1545ec' : '#607493',
      shift = a ? -6 : 0;
    svg +=
      '<g transform="translate(209 ' +
      y +
      ')"><g class="slab' +
      (a ? ' active' : '') +
      '" data-step="' +
      i +
      '">';
    svg +=
      '<path d="' +
      face +
      '" fill="' +
      (a ? '#0b34ff' : '#50659f') +
      '" opacity="' +
      (a ? '.46' : '.28') +
      '" filter="url(#slabblur)" transform="translate(0 33) scale(.96 1)"/>';
    svg +=
      '<path d="' +
      wall +
      '" fill="url(#' +
      (a ? 'bs' : 'ws') +
      ')" stroke="' +
      (a ? '#114ced' : '#93aed5') +
      '" stroke-width=".7"/>';
    svg +=
      '<path d="' +
      sheen +
      '" transform="translate(0 11)" stroke="' +
      (a ? '#79d9ff' : 'white') +
      '" stroke-width="1.2" opacity=".8"/>';
    svg += '<path d="' + sheen + '" transform="translate(0 4)" stroke="white" stroke-width=".8" opacity=".7"/>';
    svg +=
      '<path d="' +
      face +
      '" fill="url(#' +
      (a ? 'blue' : 'white') +
      ')" stroke="' +
      (a ? '#396fff' : '#aec5e6') +
      '"/>';
    svg +=
      '<path d="' +
      face +
      '" fill="url(#reflection)" stroke="white" stroke-width="1.5" transform="scale(.992 .984)"/>';
    svg +=
      '<path d="' +
      face +
      '" fill="url(#matrix)" opacity="' +
      (a ? '.52' : '.65') +
      '" transform="scale(.93)"/>';
    svg +=
      '<path d="' +
      face +
      '" stroke="' +
      (a ? '#a2dfff' : '#8aaad5') +
      '" stroke-width="1" opacity=".65" transform="scale(.9)"/>';
    svg += '<path d="' + sheen + '" stroke="#fff" opacity=".95" stroke-width="2" transform="translate(0 1)"/>';
    if (i === 1) {
      svg +=
        '<g fill="white" opacity=".95" transform="translate(0 -2)"><path d="M0 -26 43 -5 0 16 -43 -5Z"/><path d="M-43 4 -35 0 0 17 35 0 43 4 0 25Z" opacity=".66"/><path d="M-43 13 -35 9 0 26 35 9 43 13 0 34Z" opacity=".46"/></g>';
      svg +=
        '<g stroke="white" opacity=".67" stroke-width="1.35"><path d="M-132 0h15m-7.5 -4v8M117 0h15m-7.5 -4v8M-7 -61H7M0 -65v8M-7 61H7M0 57v8"/></g>';
    }
    svg +=
      '<g transform="matrix(1 .5 0 1 -128 25)" stroke="' +
      (a ? '#c2f5ff' : '#8da7d1') +
      '" opacity=".74" stroke-width="1.6">' +
      Array.from({ length: 7 }, (_, k) => '<path d="M' + k * 4 + ' 0v6"/>').join('') +
      '</g></g></g>';
    const cy = y + 5 + shift;
    labels +=
      '<g data-step="' +
      i +
      '" class="leader' +
      (a ? ' active' : '') +
      '" role="button" tabindex="0" aria-label="' +
      i +
      ' ' +
      STEPS[i - 1] +
      '"><rect x="368" y="' +
      (cy - 22) +
      '" width="226" height="45" fill="transparent"/><path d="M373 ' +
      cy +
      ' h49" stroke="' +
      cl +
      '" opacity="' +
      (a ? 1 : 0.54) +
      '" stroke-width="1"/><circle cx="374" cy="' +
      cy +
      '" r="3" fill="' +
      cl +
      '"/>' +
      (a ? '<circle cx="374" cy="' + cy + '" r="7" stroke="#2458ff" opacity=".48"/>' : '') +
      '<text fill="' +
      cl +
      '" x="433" y="' +
      (cy + 5) +
      '" font-size="14" font-weight="650">0' +
      i +
      '</text><text fill="' +
      (a ? cl : '#354968') +
      '" x="465" y="' +
      (cy + 5.5) +
      '" font-size="15.4" font-weight="' +
      (a ? 750 : 550) +
      '">' +
      STEPS[i - 1] +
      '</text></g>';
  }
  return svg + labels + '</svg>';
}
