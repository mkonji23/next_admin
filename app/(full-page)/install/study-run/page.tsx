import { Metadata } from 'next';
import React from 'react';
import styles from './page.module.css';

export const metadata: Metadata = {
    title: '총총런 안드로이드 앱 다운로드',
    description: '순공 시간을 재면 캐릭터가 함께 달리는 스터디 타이머 앱, 총총런',
    openGraph: {
        title: '총총런 안드로이드 앱 다운로드',
        description: '순공 시간을 재면 캐릭터가 함께 달리는 스터디 타이머 앱',
        images: ['https://chochomath.vercel.app/icons/study-run/icon.png']
    }
};

const APK_URL = 'https://serve-less.vercel.app/api/down/chocho-apk/download';
const IMG = '/icons/study-run';

const RUNNERS = [
    { name: '토끼', image: 'rabbit_pink_run.gif' },
    { name: '판다', image: 'panda_green_run.gif' },
    { name: '시바', image: 'shiba_cyan_run.gif' },
    { name: '카피바라', image: 'capy_apple_run.gif' }
];

const STEPS = [
    { title: 'APK 내려받기', text: '안드로이드 폰에서 다운로드 버튼을 누르면 설치 파일이 바로 저장됩니다.' },
    { title: '설치 허용하기', text: '받은 파일을 열고 안내가 나오면 "출처를 알 수 없는 앱 설치"를 허용한 뒤 설치합니다.' },
    { title: '로그인하기', text: '이름과 전화번호로 확인한 뒤 4자리 비밀번호를 입력합니다. 첫 로그인이면 비밀번호를 새로 만듭니다.' }
];

const FEATURES = [
    { icon: 'pi-clock', title: '순공 타이머', text: '공부 시간을 재는 동안 내 캐릭터가 함께 달립니다. 화면을 끄거나 잠가도 계속 기록돼요.' },
    { icon: 'pi-calendar', title: '공부 기록', text: '타임라인, 달력, 그래프로 날짜별 순공 시간과 연속 공부일을 확인합니다.' },
    { icon: 'pi-chart-bar', title: '랭킹', text: '주차별, 월별 순공 랭킹을 시상대에서 확인합니다.' },
    { icon: 'pi-box', title: '라커룸', text: '토끼, 판다, 시바, 카피바라 중 파트너를 고르고 아이템을 바꿔 줍니다.' },
    { icon: 'pi-home', title: '내 현황', text: '앱 홈에서 학원 현황 화면을 바로 볼 수 있습니다.' },
    { icon: 'pi-moon', title: '절전 모드', text: '검은 화면에 시간만 표시해 배터리를 아낍니다. 화면을 터치하면 돌아옵니다.' }
];

const FAQS = [
    { q: '타이머는 언제 멈추나요?', a: '홈 버튼이나 다른 앱으로 이동하면 나간 시점까지만 기록하고 멈춥니다. 한 번에 1시간을 달리거나, 다른 기기에서 시작하거나, 알림창의 일시정지를 눌러도 멈춥니다.' },
    { q: '아이폰에서도 설치할 수 있나요?', a: '아니요. APK는 안드로이드 전용입니다.' },
    { q: '설치가 되지 않아요.', a: '최근 안드로이드 폰(64비트)을 지원합니다. 설치 화면에서 막히면 설정에서 지금 사용하는 브라우저의 "출처를 알 수 없는 앱 설치"를 허용해 주세요.' },
    { q: '카카오톡에서 눌렀는데 받아지지 않아요.', a: '카카오톡 안의 브라우저 대신 Chrome이나 삼성 인터넷으로 이 페이지를 열어 주세요.' },
    { q: '업데이트는 어떻게 하나요?', a: '이 페이지에서 새 파일을 받아 설치하면 기존 앱 위에 덮어 설치됩니다.' }
];

function DownloadButton({ large }: { large?: boolean }) {
    return (
        <a className={large ? `${styles.button} ${styles.buttonLarge}` : styles.button} href={APK_URL}>
            <i className="pi pi-download" aria-hidden="true" />
            안드로이드 앱 다운로드
        </a>
    );
}

export default function InstallStudyRunPage() {
    return (
        <div className={styles.page}>
            <header className={styles.header}>
                <div className={`${styles.wrap} ${styles.headerInner}`}>
                    <div className={styles.brand}>
                        <img src={`${IMG}/icon.png`} alt="" />
                        <span>총총런</span>
                    </div>
                    <a className={styles.button} href={APK_URL}>
                        다운로드
                    </a>
                </div>
            </header>

            <main>
                <section className={styles.section}>
                    <div className={styles.wrap}>
                        <div className={styles.badge}>ANDROID APP</div>
                        <h1 className={styles.title}>
                            공부한 만큼 달리는
                            <br />
                            스터디 타이머 <span className={styles.accent}>총총런</span>
                        </h1>
                        <p className={styles.lead}>순공 시간을 재면 픽셀 캐릭터가 함께 달립니다. 기록을 쌓고 랭킹에 도전해 보세요.</p>
                        <div className={styles.actions}>
                            <DownloadButton large />
                            <p className={styles.note}>APK 파일 · 약 28MB · 학원생 전용</p>
                        </div>
                        <div className={styles.runners}>
                            {RUNNERS.map((runner) => (
                                <div key={runner.name} className={styles.runner}>
                                    <img src={`${IMG}/${runner.image}`} alt={`달리는 ${runner.name}`} />
                                    <span>{runner.name}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                </section>

                <section className={`${styles.section} ${styles.muted}`}>
                    <div className={styles.wrap}>
                        <h2 className={styles.heading}>설치 방법</h2>
                        <p className={styles.lead}>세 단계면 시작할 수 있습니다.</p>
                        <div className={styles.grid}>
                            {STEPS.map((step, index) => (
                                <div key={step.title} className={styles.card}>
                                    <span className={styles.icon}>{index + 1}</span>
                                    <h3>{step.title}</h3>
                                    <p>{step.text}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                </section>

                <section className={styles.section}>
                    <div className={styles.wrap}>
                        <h2 className={styles.heading}>주요 기능</h2>
                        <div className={styles.grid}>
                            {FEATURES.map((feature) => (
                                <div key={feature.title} className={styles.card}>
                                    <span className={styles.icon}>
                                        <i className={`pi ${feature.icon}`} aria-hidden="true" />
                                    </span>
                                    <h3>{feature.title}</h3>
                                    <p>{feature.text}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                </section>

                <section className={`${styles.section} ${styles.muted}`}>
                    <div className={styles.wrap}>
                        <h2 className={styles.heading}>자주 묻는 질문</h2>
                        <div className={styles.faq}>
                            {FAQS.map((faq) => (
                                <details key={faq.q}>
                                    <summary>{faq.q}</summary>
                                    <p>{faq.a}</p>
                                </details>
                            ))}
                        </div>
                    </div>
                </section>

                <section className={`${styles.section} ${styles.cta}`}>
                    <div className={styles.wrap}>
                        <h2 className={styles.heading}>오늘부터 함께 달려요</h2>
                        <p className={styles.lead}>지금 설치하고 첫 기록을 남겨 보세요.</p>
                        <div className={styles.actions}>
                            <DownloadButton large />
                        </div>
                    </div>
                </section>
            </main>

            <footer className={styles.footer}>총총런 · 학원 관리 시스템</footer>
        </div>
    );
}
