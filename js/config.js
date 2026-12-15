/*
 * 교사가 바꿀 설정입니다. 숫자만 바꾸고 저장한 뒤 index.html을 새로고침하면 됩니다.
 */
window.APP_CONFIG = {
  // 앱 제목 (시작 화면과 인쇄물에 나옵니다)
  title: '미래에서 온 편지',
  subtitle: '과학 4-2 · 4. 기후변화와 우리 생활 · 1~2차시',

  // ④ 사례 찾기: 다음 단계로 가려면 스크랩해야 하는 사례 수 (기본 2)
  minScraps: 2,

  // ⑤ 답장 쓰기: 다음 단계로 가려면 써야 하는 최소 글자 수 (기본 40, 띄어쓰기 제외)
  minReplyLength: 40,

  // ⑥ 보너스 게임: 한 판의 시간(초) (기본 45)
  gameSeconds: 45,

  // 시작 화면에서 이름을 꼭 쓰게 할지 (true: 꼭 써야 함, false: 번호만 써도 됨)
  requireName: true,

  // 기록을 저장하는 이름표. 데이터 구조를 바꾸면 끝의 숫자를 올립니다.
  storageKey: 'science4-climate-letter-v1'
};
