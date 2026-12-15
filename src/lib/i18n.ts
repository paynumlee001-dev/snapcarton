export type Lang = 'en' | 'ko'

const en = {
  'brand.tagline': 'Receipt → cart, in one shot',
  'header.settings': 'API key',
  'header.repo': 'GitHub',

  'hero.eyebrow': 'Open source · Grok for Builders',
  'hero.title1': 'Scan the shelf.',
  'hero.title2': 'Know the real price.',
  'hero.lede':
    'Point your camera at a receipt, a shelf discount tag or a weekly flyer. Grok Vision pulls out every product, its regular price and its discount, then SnapCartOn builds a cart that lands right on your coupon or free-shipping target.',
  'hero.step1': 'Snap a photo',
  'hero.step2': 'Grok reads it',
  'hero.step3': 'Hit your target',
  'hero.demoReady': 'Demo mode ready — no key needed',

  'scan.title': 'Scan',
  'scan.sub': 'Receipt · shelf tag · flyer',
  'scan.dropTitle': 'Drop a photo here',
  'scan.dropHint': 'JPG, PNG or WebP · up to 20 MB. The photo is resized in your browser before it is sent.',
  'scan.choose': 'Choose a photo',
  'scan.pasteHint': 'or press Ctrl / ⌘ + V to paste a copied screenshot',
  'scan.replace': 'Replace',
  'scan.remove': 'Remove',
  'scan.samples': 'No key? Try a sample',
  'scan.sample.receipt': 'US receipt',
  'scan.sample.tags': 'Korean shelf tags',
  'scan.sample.flyer': 'Weekly flyer',
  'scan.demoNote':
    'Samples replay a recorded Grok Vision result, so they work with no API key at all.',
  'scan.analyze': 'Scan with Grok Vision',
  'scan.analyzing': 'Reading the photo…',
  'scan.keyMissing': 'No API key yet?',
  'scan.addKey': 'Add your key',
  'scan.serverKey': 'Using the server key',
  'scan.currencyHint': 'Scanning as {currency} — follows the cart’s display currency.',
  'scan.results': 'Extracted items',
  'scan.addAll': 'Add all to cart',
  'scan.addAllDone': 'All in cart',
  'scan.add': 'Add',
  'scan.added': 'Added',
  'scan.copy': 'Copy list',
  'export.label': 'Export',
  'export.csvAria': 'Download these items as a CSV file (opens in Excel)',
  'export.jsonAria': 'Download these items as a JSON file',
  'scan.simulated': 'sample result',
  'scan.summary': '{count} items · {total}',
  'scan.oneMore': 'Add what you like — nothing is added until you say so.',
  'scan.errGeneric': 'Something went wrong while reading the photo.',
  'scan.errNoKey': 'Add your xAI API key in the settings, or try a sample.',
  'scan.errInvalidKey': 'xAI rejected that API key. Check it in the settings and try again.',
  'scan.errNoItems': 'No product lines were legible. Try a closer, sharper photo.',
  'scan.errParse': 'The model reply could not be read as product data. Please try again.',
  'scan.errNetwork': 'The scan request failed. Check your connection and try again.',
  'scan.errUnsupported': 'That file type cannot be read. Use a JPG, PNG or WebP photo.',
  'scan.errTooLarge': 'That photo is larger than 20 MB.',
  'scan.errRate': 'Too many scans in a minute. Wait a moment and try again.',

  'cart.title': 'Cart',
  'cart.sub': 'Target tracker',
  'cart.target': 'Target',
  'cart.remaining': '{amount} to go',
  'cart.reached': 'Target reached',
  'cart.over': '{amount} over',
  'cart.idle': 'Set a target to track a coupon minimum or free-shipping threshold.',
  'cart.total': 'Cart total',
  'cart.base': 'Won base {amount}',
  'cart.rate.label': 'Reference rate',
  'cart.rate.note':
    '≈ amounts are converted at this rate, not a payment rate. Your card issuer uses its own; the won amount is what is kept.',
  'cart.rate.aria': 'Reference rate: won per US dollar',
  'cart.saved': 'Saved {amount}',
  'cart.regular': 'regular {amount}',
  'cart.empty.title': 'Your cart is empty',
  'cart.empty.hint': 'Scan a photo, pick a sample, or add an item by hand.',
  'cart.edit': 'Edit',
  'cart.delete': 'Remove',
  'cart.save': 'Save',
  'cart.cancel': 'Cancel',
  'cart.field.name': 'Item',
  'cart.field.list': 'Regular',
  'cart.field.percent': 'Off %',
  'cart.field.price': 'Paid',
  'cart.field.qty': 'Qty',
  'cart.manual.name': 'Add an item',
  'cart.manual.price': 'Price',
  'cart.manual.add': 'Add',
  'cart.clear': 'Clear cart',
  'cart.clearConfirm': 'Tap again to clear',
  'cart.unitEach': 'each',
  'cart.rows': '{rows} items · {units} units',

  'import.button': 'Import',
  'import.aria': 'Restore the cart from a JSON file this app exported, or from a cart backup',
  'import.group': 'Restore',
  'import.confirmTitle': 'Restore {count} items from that file?',
  'import.confirmReplace':
    'Your current cart ({current} items) will be replaced. It is copied to the cart backup first, so nothing is lost.',
  'import.confirmEmpty': 'The cart is empty, so these lines are taken as they are.',
  'import.confirmAria': 'Confirm restoring the cart from a file',
  'import.skipped': '{count} line(s) in the file could not be read and will be skipped.',
  'import.apply': 'Restore',
  'import.cancel': 'Cancel',
  'import.errEmpty': 'That file is empty.',
  'import.errJson': 'That file is not valid JSON.',
  'import.errShape':
    'That JSON does not contain a SnapCartOn cart. Choose a file downloaded with JSON, or a cart backup.',
  'import.errNoItems': 'No readable cart lines were found in that file.',
  'import.errVersion':
    'That file was written by a newer version of SnapCartOn, so this version cannot read it.',
  'import.errBackup':
    'That backup holds no cart that could be read, so there is nothing to restore.',
  'import.errRead': 'The file could not be read.',

  'why.title': 'Why Grok Vision',
  'why.one.t': 'One photo, structured data',
  'why.one.d':
    'Grok returns line items as JSON — names, quantities, regular prices, discount rates — not a paragraph you have to re-type.',
  'why.two.t': 'Korean shelf tags included',
  'why.two.d':
    '정상가 / 판매가 / 할인율 labels are read as prices and percentages, so a Korean mart tag works like a US receipt.',
  'why.three.t': 'Verifiable, not a black box',
  'why.three.d':
    'Every extracted line is editable and every total is computed in plain TypeScript with unit tests.',
  'why.privacy':
    'Your photo leaves the browser only to run this one scan: browser → this app’s serverless function → xAI. No image, key or cart is stored on a server; the cart stays in your own localStorage.',

  'settings.title': 'xAI API key',
  'settings.intro':
    'Add your own xAI key to scan real photos. It is kept in this browser’s localStorage and sent only with your scan requests.',
  'settings.placeholder': 'xai-…',
  'settings.save': 'Save key',
  'settings.remove': 'Remove key',
  'settings.saved': 'Key saved in this browser',
  'settings.none': 'No key saved — samples still work',
  'settings.serverOn': 'A server key is configured, so scans work without your own key.',
  'settings.note':
    'The key is forwarded to api.x.ai by this app’s serverless function and is never logged or stored there. Use a key you are comfortable using in a demo app.',
  'settings.getKey': 'Get a key at console.x.ai',
  'settings.close': 'Close',

  'toast.added': 'Added {count} items to the cart',
  'toast.copied': 'Item list copied',
  'toast.exported': 'Saved {file}',
  'toast.exportFailed': 'Could not download the file',
  'toast.copyFailed': 'Could not copy to the clipboard',
  'toast.keySaved': 'API key saved',
  'toast.keyRemoved': 'API key removed',
  'toast.cleared': 'Cart cleared',
  'toast.currency': 'Currency set to {currency}',
  'toast.imported': 'Restored {count} items from the file',
  'toast.importedKept': 'Restored {count} items — the previous cart is in the backup',

  'storage.recovered.title': 'Your saved cart was repaired',
  'storage.recovered.body':
    'Part of the cart saved in this browser could not be read, so the readable lines were restored. The original data was copied to a backup before anything overwrote it.',
  'storage.recovered.legacy':
    'The cart saved in this browser could not be read, so the older saved copy was restored. The original data was copied to a backup before anything overwrote it.',
  'storage.recovered.dropped':
    '{count} of {total} lines could not be read and were skipped. The original data was copied to a backup first.',
  'storage.lost.title': 'Your saved cart could not be read',
  'storage.lost.body':
    'The cart saved in this browser was in a shape this version cannot read, so SnapCartOn starts with an empty cart. The original data was copied to a backup before anything overwrote it.',
  'storage.newer.body':
    'The cart saved in this browser comes from a newer version of SnapCartOn, so this version cannot read it. The original data was copied to a backup before anything overwrote it.',
  'storage.backup.title': 'A cart backup is still stored here',
  'storage.backup.body':
    'This browser still holds the original data from an earlier repair. Download it if you want to keep it, or clear it once it is no longer needed.',
  'storage.imported.title': 'The previous cart is kept in the backup',
  'storage.imported.body':
    'Restoring from a file replaced the cart this browser held. Download the backup to keep it, or clear it once you are happy with the restored cart.',
  'storage.meta': 'Kept as {key} · {time}',
  'storage.notSaved':
    'This browser blocked local storage, so the original could not be copied. Nothing has been overwritten yet.',
  'storage.download': 'Download backup JSON',
  'storage.preview': 'Show original',
  'storage.previewHide': 'Hide original',
  'storage.previewAria': 'Original text of the cart data that could not be read',
  'storage.clear': 'Clear backup',
  'storage.clearConfirm': 'Tap again to clear',
  'storage.clearHint': 'This backup is the only copy of the data that could not be read.',
  'storage.dismiss': 'Dismiss',
  'storage.downloadFailed': 'The backup file could not be downloaded.',

  'toast.backupCleared': 'Cart backup cleared',

  'footer.license': 'MIT licensed',
  'footer.built': 'Built with React + Vite, deployed on Vercel',
}

export type MessageKey = keyof typeof en
export type Dict = Record<MessageKey, string>

const ko: Dict = {
  'brand.tagline': '영수증 한 장으로 장바구니까지',
  'header.settings': 'API 키',
  'header.repo': 'GitHub',

  'hero.eyebrow': '오픈소스 · Grok for Builders',
  'hero.title1': '매대를 스캔하고,',
  'hero.title2': '진짜 가격을 보세요.',
  'hero.lede':
    '영수증, 매대 할인 가격표, 주간 전단지를 카메라로 찍으면 Grok Vision이 품목·정상가·할인율을 읽어 냅니다. SnapCartOn은 그 품목으로 쿠폰 최소 금액이나 무료배송 기준에 딱 맞는 장바구니를 만들어 줍니다.',
  'hero.step1': '사진 찍기',
  'hero.step2': 'Grok이 읽기',
  'hero.step3': '목표 금액 채우기',
  'hero.demoReady': '데모 모드 준비됨 — 키 없이 체험',

  'scan.title': '스캔',
  'scan.sub': '영수증 · 매대 가격표 · 전단지',
  'scan.dropTitle': '사진을 끌어다 놓으세요',
  'scan.dropHint': 'JPG·PNG·WebP · 20MB까지. 전송 전에 브라우저에서 크기를 줄입니다.',
  'scan.choose': '사진 선택',
  'scan.pasteHint': '또는 복사한 스크린샷을 Ctrl / ⌘ + V로 붙여넣으세요',
  'scan.replace': '바꾸기',
  'scan.remove': '지우기',
  'scan.samples': '키 없이 체험하기',
  'scan.sample.receipt': '미국 영수증',
  'scan.sample.tags': '한국 할인 가격표',
  'scan.sample.flyer': '주간 전단지',
  'scan.demoNote': '샘플은 미리 받아 둔 Grok Vision 결과를 재생합니다. API 키가 없어도 그대로 동작합니다.',
  'scan.analyze': 'Grok Vision으로 스캔',
  'scan.analyzing': '사진을 읽는 중…',
  'scan.keyMissing': '아직 API 키가 없으신가요?',
  'scan.addKey': '키 등록',
  'scan.serverKey': '서버 키로 동작 중',
  'scan.currencyHint': '{currency} 기준으로 스캔합니다 — 장바구니 표시 통화를 따릅니다.',
  'scan.results': '추출된 품목',
  'scan.addAll': '전체 장바구니 담기',
  'scan.addAllDone': '모두 담김',
  'scan.add': '담기',
  'scan.added': '담김',
  'scan.copy': '목록 복사',
  'export.label': '내보내기',
  'export.csvAria': '이 품목들을 CSV 파일로 내려받기 (엑셀에서 열림)',
  'export.jsonAria': '이 품목들을 JSON 파일로 내려받기',
  'scan.simulated': '샘플 결과',
  'scan.summary': '{count}개 품목 · {total}',
  'scan.oneMore': '원하는 품목만 담으세요. 담기 전에는 장바구니가 바뀌지 않습니다.',
  'scan.errGeneric': '사진을 읽는 중 문제가 생겼습니다.',
  'scan.errNoKey': '설정에서 xAI API 키를 등록하거나 샘플로 체험해 보세요.',
  'scan.errInvalidKey': 'xAI가 이 API 키를 거부했습니다. 설정에서 키를 확인해 주세요.',
  'scan.errNoItems': '읽을 수 있는 품목이 없습니다. 더 가까이, 선명하게 찍어 주세요.',
  'scan.errParse': '모델 응답을 품목 데이터로 읽지 못했습니다. 다시 시도해 주세요.',
  'scan.errNetwork': '스캔 요청이 실패했습니다. 연결을 확인하고 다시 시도해 주세요.',
  'scan.errUnsupported': '읽을 수 없는 파일 형식입니다. JPG·PNG·WebP 사진을 사용해 주세요.',
  'scan.errTooLarge': '사진이 20MB를 넘습니다.',
  'scan.errRate': '1분에 너무 많이 스캔했습니다. 잠시 후 다시 시도해 주세요.',

  'cart.title': '장바구니',
  'cart.sub': '목표 금액 트래커',
  'cart.target': '목표 금액',
  'cart.remaining': '{amount} 남음',
  'cart.reached': '목표 달성',
  'cart.over': '{amount} 초과',
  'cart.idle': '쿠폰 최소 금액이나 무료배송 기준을 목표로 정해 보세요.',
  'cart.total': '장바구니 합계',
  'cart.base': '원화 기준 {amount}',
  'cart.rate.label': '참고 환율',
  'cart.rate.note':
    '≈ 표시 금액은 이 환율로 환산한 참고값이며 실제 결제 환율이 아닙니다. 카드사 환율은 따로 적용되고, 기준은 원화 금액입니다.',
  'cart.rate.aria': '참고 환율: 1달러당 원화',
  'cart.saved': '{amount} 아낌',
  'cart.regular': '정상가 {amount}',
  'cart.empty.title': '장바구니가 비었습니다',
  'cart.empty.hint': '사진을 스캔하거나 샘플을 골라 보세요. 직접 추가할 수도 있습니다.',
  'cart.edit': '수정',
  'cart.delete': '삭제',
  'cart.save': '저장',
  'cart.cancel': '취소',
  'cart.field.name': '품목',
  'cart.field.list': '정상가',
  'cart.field.percent': '할인 %',
  'cart.field.price': '판매가',
  'cart.field.qty': '수량',
  'cart.manual.name': '품목 직접 추가',
  'cart.manual.price': '가격',
  'cart.manual.add': '추가',
  'cart.clear': '전체 비우기',
  'cart.clearConfirm': '한 번 더 누르면 비웁니다',
  'cart.unitEach': '개',
  'cart.rows': '품목 {rows}개 · 수량 {units}개',

  'import.button': '불러오기',
  'import.aria': '내보낸 JSON 파일이나 장바구니 백업 파일로 장바구니 복원',
  'import.group': '복원',
  'import.confirmTitle': '이 파일에서 {count}개 항목을 복원할까요?',
  'import.confirmReplace':
    '지금 장바구니({current}개 항목)는 이 내용으로 바뀝니다. 바뀌기 전 장바구니는 백업에 남겨 두므로 잃지 않습니다.',
  'import.confirmEmpty': '장바구니가 비어 있어 파일의 항목을 그대로 담습니다.',
  'import.confirmAria': '파일에서 장바구니 복원 확인',
  'import.skipped': '파일의 {count}개 항목은 읽을 수 없어 건너뜁니다.',
  'import.apply': '복원',
  'import.cancel': '취소',
  'import.errEmpty': '빈 파일입니다.',
  'import.errJson': 'JSON 형식이 아니거나 깨져 있습니다.',
  'import.errShape':
    'SnapCartOn 장바구니가 들어 있지 않은 JSON입니다. JSON으로 내려받은 파일이나 장바구니 백업 파일을 골라 주세요.',
  'import.errNoItems': '파일에서 읽을 수 있는 장바구니 항목을 찾지 못했습니다.',
  'import.errVersion':
    '더 새로운 버전의 SnapCartOn이 만든 파일이라 이 버전에서는 읽을 수 없습니다.',
  'import.errBackup': '이 백업에는 읽을 수 있는 장바구니가 없어 복원할 내용이 없습니다.',
  'import.errRead': '파일을 읽지 못했습니다.',

  'why.title': '왜 Grok Vision인가',
  'why.one.t': '사진 한 장이 구조화된 데이터로',
  'why.one.d':
    'Grok은 품목명·수량·정상가·할인율을 JSON으로 돌려줍니다. 다시 타이핑해야 하는 문단이 아닙니다.',
  'why.two.t': '한국 매대 가격표까지',
  'why.two.d': '정상가·판매가·할인율 표기를 가격과 퍼센트로 읽어, 한국 마트 가격표도 영수증처럼 다룹니다.',
  'why.three.t': '검증 가능한 계산',
  'why.three.d': '추출된 모든 줄은 직접 수정할 수 있고, 모든 합계는 단위 테스트가 붙은 순수 TypeScript로 계산합니다.',
  'why.privacy':
    '사진은 이 한 번의 스캔을 위해서만 브라우저를 떠납니다: 브라우저 → 이 앱의 서버리스 함수 → xAI. 이미지·키·장바구니는 서버에 저장되지 않고, 장바구니는 브라우저 localStorage에만 남습니다.',

  'settings.title': 'xAI API 키',
  'settings.intro':
    '직접 찍은 사진을 스캔하려면 본인의 xAI 키를 등록하세요. 이 브라우저의 localStorage에만 저장되고, 스캔 요청에만 함께 전송됩니다.',
  'settings.placeholder': 'xai-…',
  'settings.save': '키 저장',
  'settings.remove': '키 삭제',
  'settings.saved': '이 브라우저에 키가 저장되어 있습니다',
  'settings.none': '저장된 키 없음 — 샘플은 그대로 동작합니다',
  'settings.serverOn': '서버 키가 설정되어 있어 내 키 없이도 스캔됩니다.',
  'settings.note':
    '키는 이 앱의 서버리스 함수가 api.x.ai로 전달하며, 서버에 기록하거나 저장하지 않습니다. 데모 앱에 사용해도 괜찮은 키를 권장합니다.',
  'settings.getKey': 'console.x.ai에서 키 발급',
  'settings.close': '닫기',

  'toast.added': '{count}개 품목을 담았습니다',
  'toast.copied': '품목 목록을 복사했습니다',
  'toast.exported': '{file} 파일을 저장했습니다',
  'toast.exportFailed': '파일을 내려받지 못했습니다',
  'toast.copyFailed': '클립보드에 복사하지 못했습니다',
  'toast.keySaved': 'API 키를 저장했습니다',
  'toast.keyRemoved': 'API 키를 삭제했습니다',
  'toast.cleared': '장바구니를 비웠습니다',
  'toast.currency': '표시 통화: {currency}',
  'toast.imported': '파일에서 {count}개 항목을 복원했습니다',
  'toast.importedKept': '{count}개 항목을 복원했습니다 — 이전 장바구니는 백업에 있습니다',

  'storage.recovered.title': '저장된 장바구니를 복구했습니다',
  'storage.recovered.body':
    '이 브라우저에 저장된 장바구니의 일부를 읽지 못해, 읽을 수 있는 항목만 복원했습니다. 원본 데이터는 덮어쓰기 전에 백업해 두었습니다.',
  'storage.recovered.legacy':
    '이 브라우저에 저장된 장바구니를 읽을 수 없어, 이전에 저장되어 있던 사본으로 복구했습니다. 원본 데이터는 덮어쓰기 전에 백업해 두었습니다.',
  'storage.recovered.dropped':
    '전체 {total}개 중 {count}개 항목을 읽지 못해 건너뛰었습니다. 원본 데이터는 덮어쓰기 전에 백업해 두었습니다.',
  'storage.lost.title': '저장된 장바구니를 읽지 못했습니다',
  'storage.lost.body':
    '이 브라우저에 저장된 장바구니가 이 버전에서 읽을 수 없는 형식이라 빈 장바구니로 시작합니다. 원본 데이터는 덮어쓰기 전에 백업해 두었습니다.',
  'storage.newer.body':
    '이 브라우저의 장바구니는 더 새로운 버전의 SnapCartOn이 저장한 것이라 이 버전에서는 읽을 수 없습니다. 원본 데이터는 덮어쓰기 전에 백업해 두었습니다.',
  'storage.backup.title': '장바구니 원본 백업이 남아 있습니다',
  'storage.backup.body':
    '이전에 복구하면서 백업해 둔 원본 데이터가 이 브라우저에 남아 있습니다. 필요하면 내려받고, 더 필요 없으면 비워 주세요.',
  'storage.imported.title': '이전 장바구니를 백업에 보관했습니다',
  'storage.imported.body':
    '파일에서 복원하면서 이 브라우저의 장바구니가 바뀌었습니다. 남겨 두려면 백업을 내려받고, 복원된 장바구니가 마음에 들면 비워 주세요.',
  'storage.meta': '{key}에 보관 · {time}',
  'storage.notSaved':
    '이 브라우저가 로컬 저장소를 막고 있어 원본을 복사하지 못했습니다. 아직 아무것도 덮어쓰지 않았습니다.',
  'storage.download': '백업 JSON 내려받기',
  'storage.preview': '원본 보기',
  'storage.previewHide': '원본 접기',
  'storage.previewAria': '읽지 못한 장바구니 데이터의 원본',
  'storage.clear': '백업 비우기',
  'storage.clearConfirm': '한 번 더 누르면 비웁니다',
  'storage.clearHint': '이 백업이 읽지 못한 데이터의 유일한 사본입니다.',
  'storage.dismiss': '안내 닫기',
  'storage.downloadFailed': '백업 파일을 내려받지 못했습니다.',

  'toast.backupCleared': '장바구니 백업을 비웠습니다',

  'footer.license': 'MIT 라이선스',
  'footer.built': 'React + Vite로 제작, Vercel 배포',
}

export const messages: Record<Lang, Dict> = { en, ko }

export function t(lang: Lang, key: MessageKey, vars?: Record<string, string | number>): string {
  const template = messages[lang][key] ?? messages.en[key] ?? key
  if (!vars) return template
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match,
  )
}

export const LANG_STORAGE_KEY = 'snapcarton.lang.v1'
