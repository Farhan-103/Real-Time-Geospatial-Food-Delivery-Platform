// Original inline illustration for the public account pages. All scenery stays local.
export function DeliveryScene() {
  return (
    <svg
      className="scene"
      aria-hidden="true"
      viewBox="0 0 660 500"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <g id="wheel">
          <circle r="53" fill="#24263a" />
          <circle r="36" fill="#fff5dd" />
          <circle r="27" fill="#afb5b4" />
          <circle r="18" fill="#747e88" />
          <circle r="8" fill="#24263a" />
        </g>
        <g id="tree">
          <path fill="#80a981" d="M0 0C-61-2-27-136 0-136S61-2 0 0Z" />
          <path
            d="M0 18v-111M0-49l16-17M0-29l-18-15"
            fill="none"
            stroke="#467768"
            strokeWidth="4"
            strokeLinecap="round"
          />
        </g>
        <g id="cloud" fill="#fff9ed">
          <path d="M0 0q4-22 23-19c8-41 60-32 62-2Q110-23 115 0Z" />
        </g>
        <pattern id="window" width="28" height="35" patternUnits="userSpaceOnUse">
          <rect width="12" height="20" x="6" y="5" fill="#fff1d6" />
        </pattern>
      </defs>
      {/* A warm skyline behind the neighborhood shops. */}
      <circle cx="334" cy="265" r="219" fill="#ffd69b" />
      <use href="#cloud" x="65" y="128" />
      <use href="#cloud" transform="translate(405 88) scale(.68)" />
      <path
        fill="#f6ba8c"
        d="M0 387V212h54v-32h45v54h57v-77h36v-16h14v16h32v56h51v-32h74v43h57v-92h65v53h35v-14h44v65h60v-83h36v234Z"
      />
      <path
        fill="url(#window)"
        opacity=".62"
        d="M0 350V219h54v-32h45v70h57v-92h82v65h182v-90h65v80h49v130Z"
      />
      <path
        fill="#eda17f"
        d="M0 380v-92l85-57 82 57v-60h85v95h101v-67h68v-40l77-42 61 42v164Z"
      />
      <use href="#tree" transform="translate(48 370) scale(1.17)" />
      <use href="#tree" transform="translate(119 370) scale(.7)" />
      <path
        d="M0 367Q36 317 79 355Q100 302 153 336Q177 292 248 361L660 365V404H0Z"
        fill="#4d8875"
      />
      {/* The corner restaurant and striped awning. */}
      <path fill="#ffedc2" d="M496 210h164v181H496z" />
      <path fill="#ed9462" d="M491 200h169v14H491z" />
      <path fill="#426767" d="M511 265h54v126h-54zm65 0h84v90h-84z" />
      <path d="M520 272h34v84h-34zm65 0h75v73h-75z" fill="#84ac9f" />
      <path d="M511 259h149M616 268v83" stroke="#365456" strokeWidth="7" />
      <path d="M498 216h162v48H479z" fill="#fff5dd" />
      <path
        d="M498 216h23l-12 48h-30zm46 0h23l-4 48h-27zm46 0h23l4 48h-27zm46 0h24v48h-16z"
        fill="#ee5234"
      />
      <path
        d="M479 264a15 15 0 0 0 30 0m27 0a13.5 14 0 0 0 27 0m27 0a13.5 14 0 0 0 27 0m27 0a14 14 0 0 0 28 0"
        fill="#c53725"
      />
      <path
        d="M509 264a13.5 14 0 0 0 27 0m27 0a13.5 14 0 0 0 27 0m27 0a13.5 14 0 0 0 27 0"
        fill="#ffe4ba"
      />
      <use href="#tree" transform="translate(619 385) scale(.82)" />
      <path fill="#f4b480" d="M0 391h660v109H0z" />
      <path fill="#fee6bd" d="M0 402h660v98H0z" />
      <path
        stroke="#fff7de"
        strokeWidth="6"
        strokeLinecap="round"
        d="M0 429h93m476 0h91M53 465h117m297 0h94"
      />
      <ellipse cx="330" cy="432" rx="246" ry="14" fill="#cf7956" opacity=".42" />
      {/* A dotted route to the destination. */}
      <path
        d="M87 201C9 123 198 13 310 53S464 185 545 133"
        fill="none"
        stroke="#c3764e"
        strokeWidth="3"
        strokeDasharray="6 10"
        strokeLinecap="round"
      />
      <g transform="translate(550 89) rotate(10)">
        <path fill="#e94027" d="M0 54Q-38 11-38-8a38 38 0 0 1 76 0Q38 11 0 54Z" />
        <circle cy="-8" r="15" fill="#fff5e0" />
      </g>
      {/* Wheels, suspension and the courier's insulated box. */}
      <use href="#wheel" x="193" y="380" />
      <use href="#wheel" x="467" y="380" />
      <path d="M434 290l33 90" stroke="#353548" strokeWidth="15" strokeLinecap="round" />
      <path fill="#bd3528" d="M128 204h102v97H117v-86q0-11 11-11Z" />
      <rect x="146" y="204" width="92" height="96" rx="10" fill="#f34a27" />
      <rect x="111" y="198" width="131" height="22" rx="6" fill="#ff7040" />
      <path fill="#d53a24" d="M111 215h131v7H111z" />
      <path fill="#fff8e4" d="M167 263a24 24 0 0 1 48 0zm-4 4h56l-4 5h-48Z" />
      <circle cx="191" cy="238" r="4" fill="#fff8e4" />
      <path
        d="M72 242h31M47 264h48m-8 22h17"
        stroke="#fff9e8"
        strokeWidth="6"
        strokeLinecap="round"
      />
      {/* Red scooter with a cream headlamp and step-through frame. */}
      <path fill="#c63828" d="M124 308h179l21 51h58l31-101 32 46-45 90H272l-20-58-128-5Z" />
      <path
        fill="#fc512a"
        d="M116 365q0-64 69-64h102q23 4 32 38l9 31h53q45-43 20-120l32-4q32 66-7 113l-31 27H280l-10-21Z"
      />
      <path fill="#ff7b42" d="M128 343q10-34 61-34h44q-76 9-85 34Z" />
      <path d="M168 300h137" stroke="#232739" strokeWidth="19" strokeLinecap="round" />
      <path d="M130 356h142" stroke="#e93c22" strokeWidth="5" strokeLinecap="round" />
      <path d="M182 380h88" stroke="#565568" strokeWidth="25" strokeLinecap="round" />
      <path d="M180 377h66" stroke="#959ba2" strokeWidth="6" strokeLinecap="round" />
      <path fill="#f6502d" d="M400 365c14-62 101-76 127-9l-13 3q-47-58-104 11Z" />
      <path fill="#f64a24" d="M392 254l-6-25 54-11q19 4 21 26l-24 11Z" />
      <ellipse
        cx="450"
        cy="235"
        rx="11"
        ry="19"
        fill="#fff8d7"
        transform="rotate(-13 450 235)"
      />
      <path stroke="#292b40" strokeWidth="6" d="M420 232l-13-39" />
      <ellipse
        fill="#272c40"
        cx="403"
        cy="189"
        rx="14"
        ry="10"
        transform="rotate(23 403 189)"
      />
      {/* Rider, jacket, bent knee and shoes. */}
      <path
        fill="#26283e"
        d="M251 237l58 3 55 23q15 8 9 27l-27 64-32-5 12-54-63-1q-34-2-12-57Z"
      />
      <path fill="#41425d" d="M262 255l69 20q20 5 16 21l-17 52h-17l12-53-57-1Z" />
      <path fill="#fffbec" d="M314 342l30 3 11 8 24 5q8 6 1 12h-75Z" />
      <path stroke="#24283c" strokeWidth="5" d="M305 370h78" />
      <path fill="#ae552f" d="M284 125l33 9-6 33-42-5Z" />
      <path fill="#f34626" d="M269 148q36-9 55 17l5 88q-35-2-89 9-6-79 29-114Z" />
      <path fill="#bf3024" d="M239 258q7-76 42-88l7 71 40 8v10l-90 10Z" />
      <path fill="#ed905c" d="M350 216l47 9 15-3q12-2 17 14l-7 6-24-3-68 3Z" />
      <path
        fill="#ff6535"
        d="M290 163q21-12 39 14l26 31 29 9-7 24-40-2q-11-1-17-11l-34-39q-9-15 4-26Z"
      />
      <path d="M372 214l-6 26" stroke="#ffeace" strokeWidth="6" />
      {/* Helmet and face in profile. */}
      <path fill="#24283c" d="M269 101h69v26l-30 17-32-8Z" />
      <path fill="#f6a46a" d="M297 87l46 4 1 20 7 10-7 4q0 22-19 21-23-2-28-19Z" />
      <path fill="#24283c" d="M295 93h45q-4 11-19 12l-9 18-9 1Z" />
      <circle cx="309" cy="122" r="8" fill="#ed945f" />
      <circle cx="336" cy="112" r="2.6" fill="#252438" />
      <path d="M333 133q5 2 10-1" stroke="#913d32" strokeWidth="2.5" fill="none" />
      <path fill="#fa512b" d="M262 126q-11-68 45-70 34-1 44 38l-43 10-7 31-34-1Z" />
      <path fill="#ff8151" d="M268 105q3-38 39-42-25 10-27 42Z" />
      <path d="M304 104l56-13" stroke="#bd3024" strokeWidth="8" strokeLinecap="round" />
      <circle cx="292" cy="116" r="12" fill="#292d41" />
      <circle cx="292" cy="116" r="6" fill="#fff2d6" />
      <path d="M299 125l20 22" stroke="#28283c" strokeWidth="5" />
    </svg>
  );
}
