// The same folded blue shapes as the Atlas mark, stretched out into an alpine skyline.
export default function Backdrop() {
  return (
    <svg className="setup-landscape" viewBox="0 0 1600 820" preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id="atlas-ridge" x1="0" y1="0" x2="0.15" y2="1">
          <stop stopColor="var(--ridge)" /><stop offset="1" stopColor="var(--haze)" />
        </linearGradient>
        <linearGradient id="atlas-valley" x1=".1" y1="0" x2=".9" y2="1">
          <stop stopColor="var(--hill)" /><stop offset=".56" stopColor="var(--ridge)" /><stop offset="1" stopColor="var(--hill)" />
        </linearGradient>
        <linearGradient id="atlas-foreground" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="var(--near)" /><stop offset="1" stopColor="var(--base)" />
        </linearGradient>
      </defs>
      <path fill="url(#atlas-ridge)" opacity=".55" d="M0 354 63 326Q85 315 102 323L201 373 258 357 342 304Q370 280 395 296L665 432 892 454 1044 306 1104 332 1145 317 1247 367 1400 277Q1423 263 1442 278L1539 332 1600 301V820H0Z" />
      <path fill="url(#atlas-ridge)" d="M0 426 114 392 166 401 275 358Q292 349 309 360L528 469 686 482 1022 422 1170 438 1242 397 1290 405 1599 294 1600 820H0Z" />
      <path fill="url(#atlas-valley)" d="M0 324C165 368 198 474 422 520S736 570 900 601Q998 553 1139 533L1345 450Q1418 413 1460 426L1600 471V820H0Z" />
      <path fill="url(#atlas-ridge)" d="M1600 396C1436 431 1396 533 1190 561S956 626 761 656L1600 820Z" />
      <path fill="url(#atlas-valley)" d="M0 503C190 524 193 590 375 624S661 653 847 707L1184 636 1318 619Q1480 592 1600 520V820H0Z" />
      <path fill="url(#atlas-foreground)" d="M0 589C164 597 217 653 391 703S705 735 872 792Q998 739 1161 718C1331 686 1460 593 1600 595V820H0Z" />
      <path fill="var(--base)" opacity=".6" d="M0 670Q112 680 229 740T577 820H0ZM1600 698Q1414 716 1100 820H1600Z" />
    </svg>
  )
}
