#!/bin/zsh -l
cd -- "${0:A:h}"
if ! command -v node >/dev/null 2>&1 || ! node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 24 ? 0 : 1)' 2>/dev/null; then
  print '쉬쉬를 실행하려면 Node.js 24 이상이 필요해요. README.md를 확인해 주세요.'
  read -k 1 '?아무 키나 누르면 닫혀요.'
  exit 1
fi
print '쉬쉬가 열리면 http://localhost:3000 에서 만나요.'
print '종료하려면 이 창에서 Control + C를 누르세요.'
npm run dev
