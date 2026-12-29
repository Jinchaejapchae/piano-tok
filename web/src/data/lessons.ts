import type { InteractiveLesson } from '../types/music';

export const BUILTIN_LESSONS: InteractiveLesson[] = [
  {
    id: 'lesson-stage-1',
    stage: 1,
    title: '레슨 1 · 도 찾기와 5손가락 자리',
    subtitle: '검은 건반 2개 왼쪽이 바로 도!',
    keyboardRange: { startMidi: 60, endMidi: 72 },
    followUpSongId: 's1-five-finger-stairs',
    steps: [
      {
        id: 'l1-s1',
        title: '검은 건반 친구들을 살펴보자',
        description:
          '피아노의 검은 건반은 2개 묶음과 3개 묶음이 번갈아 나와요. 검은 건반 2개 묶음의 바로 왼쪽 흰 건반이 언제나 "도"랍니다!',
        tip: '반짝이는 분홍색 건반이 가운데 도(C4)예요.',
        kind: 'info',
        highlightMidis: [60, 61, 63, 72],
        clefPreview: 'treble',
      },
      {
        id: 'l1-s2',
        title: '직접 "도"를 3번 눌러보자!',
        description: '검은 건반 2개 왼쪽에 있는 반짝이는 "도" 건반을 엄지(1번 손가락)로 3번 톡톡 눌러보세요.',
        kind: 'key-drill',
        highlightMidis: [60],
        targetMidis: [60],
        requiredHits: 3,
      },
      {
        id: 'l1-s3',
        title: '오른손 5손가락 자리 익히기',
        description:
          '엄지(1)=도, 검지(2)=레, 중지(3)=미, 약지(4)=파, 새끼(5)=솔! 다섯 손가락을 나란히 올려놓고 "도-레-미-파-솔" 순서로 눌러볼까요?',
        kind: 'key-drill',
        highlightMidis: [60, 62, 64, 65, 67],
        targetMidis: [60, 62, 64, 65, 67],
        requiredHits: 5,
      },
    ],
  },
  {
    id: 'lesson-stage-2',
    stage: 2,
    title: '레슨 2 · 한 옥타브와 음표 길이',
    subtitle: '라·시·높은 도와 4분·2분·온음표',
    keyboardRange: { startMidi: 60, endMidi: 74 },
    followUpSongId: 's2-octave-walk',
    steps: [
      {
        id: 'l2-s1',
        title: '새로운 친구: 라 · 시 · 높은 도',
        description:
          '솔 다음에는 라(A), 시(B), 그리고 한 옥타브 높은 도(C5)가 이어져요. 검은 건반 3개 묶음 오른쪽 옆이 시, 그 다음이 높은 도예요.',
        tip: '높은 도는 오선보 셋째 칸에 살아요!',
        kind: 'info',
        highlightMidis: [69, 71, 72],
        clefPreview: 'treble',
      },
      {
        id: 'l2-s2',
        title: '라 · 시 · 높은 도 눌러보기',
        description: '반짝이는 라 → 시 → 높은 도 건반을 차례대로 눌러 소리를 들어보세요.',
        kind: 'key-drill',
        highlightMidis: [69, 71, 72],
        targetMidis: [69, 71, 72],
        requiredHits: 3,
      },
      {
        id: 'l2-s3',
        title: '음표의 길이를 알아보자',
        description:
          '까만 동그라미 4분음표(♩)는 1박, 속이 빈 2분음표(𝅗𝅥)는 2박, 기둥 없는 온음표(𝅝)는 4박 동안 길게 울려요. 꼬리가 달린 8분음표(♪)는 반 박자로 빠르게 톡!',
        tip: '이제 한 옥타브 계단 연습곡으로 리듬을 느껴볼까요?',
        kind: 'info',
        highlightMidis: [60, 64, 67, 72],
        clefPreview: 'treble',
      },
    ],
  },
  {
    id: 'lesson-stage-3',
    stage: 3,
    title: '레슨 3 · 검은 건반(#/♭)과 손가락 돌리기',
    subtitle: '반음 올리기·내리기와 C장조 음계',
    keyboardRange: { startMidi: 60, endMidi: 74 },
    followUpSongId: 's3-c-major-scale',
    steps: [
      {
        id: 'l3-s1',
        title: '올림표(♯)와 내림표(♭)의 비밀',
        description:
          '♯(샵)은 바로 오른쪽 반음 위로, ♭(플랫)은 바로 왼쪽 반음 아래로 가라는 뜻이에요. 그래서 파♯(F♯)은 파 바로 오른쪽 검은 건반, 시♭(B♭)은 시 바로 왼쪽 검은 건반이에요!',
        kind: 'info',
        highlightMidis: [66, 70],
        clefPreview: 'treble',
      },
      {
        id: 'l3-s2',
        title: '파♯과 시♭을 직접 찾아 눌러보자!',
        description: '파 오른쪽 검은 건반(파♯)과 시 왼쪽 검은 건반(시♭)을 차례로 눌러보세요.',
        kind: 'key-drill',
        highlightMidis: [66, 70],
        targetMidis: [66, 70],
        requiredHits: 2,
      },
      {
        id: 'l3-s3',
        title: '엄지 돌리기 (1-2-3 → 1-2-3-4-5)',
        description:
          '도(1)-레(2)-미(3)까지 치고 나서, 엄지(1번)를 중지 아래로 쏙 넣어 파(1)를 누르면 한 옥타브를 부드럽게 올라갈 수 있어요!',
        tip: '지금 바로 C장조 음계 연습곡에서 써먹어 봐요.',
        kind: 'info',
        highlightMidis: [60, 62, 64, 65],
        clefPreview: 'treble',
      },
    ],
  },
  {
    id: 'lesson-stage-4',
    stage: 4,
    title: '레슨 4 · 낮은음자리표와 왼손 화음',
    subtitle: '대보표 읽기와 양손 합주 첫걸음',
    keyboardRange: { startMidi: 48, endMidi: 72 },
    followUpSongId: 's4-lh-chords-warmup',
    steps: [
      {
        id: 'l4-s1',
        title: '하늘색 건반은 왼손 차례!',
        description:
          '중급부터는 오선보가 위(높은음자리표·오른손 핑크)와 아래(낮은음자리표·왼손 하늘색) 두 줄로 나와요. 낮은음자리표 점 두 개 사이 넷째 줄이 바로 "파(F3)"예요.',
        kind: 'info',
        highlightMidis: [48, 53, 55],
        clefPreview: 'grand',
      },
      {
        id: 'l4-s2',
        title: '왼손 도 · 파 · 솔 자리 익히기',
        description: '가운데 도보다 한 옥타브 아래의 도(C3), 파(F3), 솔(G3)을 왼손으로 차례로 눌러보세요.',
        kind: 'key-drill',
        highlightMidis: [48, 53, 55],
        targetMidis: [48, 53, 55],
        requiredHits: 3,
      },
      {
        id: 'l4-s3',
        title: '왼손 화음(C코드) 눌러보기',
        description:
          '도(C3)와 솔(G3)을 함께 누르면 멋진 반주 소리가 나요! 한 손 연습 버튼을 누르면 반대손이 자동으로 반주해 주니 천천히 도전해 보세요.',
        kind: 'key-drill',
        highlightMidis: [48, 55],
        targetMidis: [48, 55],
        requiredHits: 2,
      },
    ],
  },
];
