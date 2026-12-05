'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useHttp } from '@/util/axiosInstance';
import withStudentAuth, { StudentAuthData } from '@/components/hoc/withStudentAuth';
import { Card } from 'primereact/card';
import { Tag } from 'primereact/tag';
import { Button } from 'primereact/button';
import { Calendar } from 'primereact/calendar';
import { Dialog } from 'primereact/dialog';
import dayjs, { Dayjs } from 'dayjs';
import { ATTENDANCE_STATUS_OPTIONS } from '@/constants/attendance';
import { AI_STUDENT_COMMENTS } from '@/constants/aiComments';
import AchievementCard from './AchievementCard';
import WeeklyReportList from './WeeklyReportList';
import AIStudentComment from './AIStudentComment';
import StatsCardsRow from './StatsCardsRow';
import ChartsRow from './ChartsRow';
import DetailsTable from './DetailsTable';
import ProfileSelectionDialog from './modals/ProfileSelectionDialog';
import StudyStopwatchCard from './StudyStopwatchCard';
import StudyRankingCard from './StudyRankingCard';
import useStudentAuthStore from '@/store/useStudentAuthStore';
import { useRefreshStore } from '@/store/useRefreshStore';
import { useCustomModal } from '@/hooks/useCustomModal';
import { LayoutContext } from '@/layout/context/layoutcontext';
import { useContext } from 'react';
import { PrimeReactContext } from 'primereact/api';
import { getRandomLoadingGif } from '@/constants/loadingGifs';
import { getFullProfileIcons } from '@/constants/profileIcons';
interface StudentStatusContentProps {
    studentAuthData?: StudentAuthData;
}

const StudentStatusContent = ({ studentAuthData }: StudentStatusContentProps) => {
    const http = useHttp();
    const { clearStudentAuth } = useStudentAuthStore();
    const { layoutConfig, setLayoutConfig } = useContext(LayoutContext);
    const { changeTheme } = useContext(PrimeReactContext);
    const isDark = layoutConfig.colorScheme === 'dark';
    const [loading, setLoading] = useState(true);
    const [stats, setStats] = useState<any>(null);
    const [currentDate, setCurrentDate] = useState<Dayjs>(dayjs());
    const [chartData, setChartData] = useState<any>({});
    const [expandedRows, setExpandedRows] = useState<any>({});
    const [globalRank, setGlobalRank] = useState<number>(0);
    const [classRanks, setClassRanks] = useState<Record<string, number>>({});
    const [studentInfo, setStudentInfo] = useState<{ school?: string; grade?: string }>({});
    const [praiseTopRankers, setPraiseTopRankers] = useState<any[]>([]);
    const [totalHomeworkAvg, setTotalHomeworkAvg] = useState<number>(0);
    const [profileImage, setProfileImage] = useState<string>(studentAuthData?.profile || '');
    const [showProfileDialog, setShowProfileDialog] = useState(false);
    const [hasSeenProfileNew, setHasSeenProfileNew] = useState<boolean>(() => {
        if (typeof window === 'undefined') return true;
        try {
            return localStorage.getItem('has_seen_profile_new_badge_v1') === 'true';
        } catch {
            return false;
        }
    });

    const handleOpenProfileDialog = () => {
        setShowProfileDialog(true);
        if (!hasSeenProfileNew) {
            setHasSeenProfileNew(true);
            try {
                localStorage.setItem('has_seen_profile_new_badge_v1', 'true');
            } catch (e) {
                console.error(e);
            }
        }
    };
    const [winImage, setWinImage] = useState<string>('');
    const [showBadgePreview, setShowBadgePreview] = useState(false);
    const { openModal } = useCustomModal();
    const { noticeRefreshSignal } = useRefreshStore();
    const [notices, setNotices] = useState<any[]>([]);
    const [allStudentClassIds, setAllStudentClassIds] = useState<string[]>([]);
    const [closedClassIds, setClosedClassIds] = useState<Set<string>>(new Set());
    const [hasCheckedNotice, setHasCheckedNotice] = useState(false);
    const [noticeReadVersion, setNoticeReadVersion] = useState(0);
    const [randomLoadingGif, setRandomLoadingGif] = useState<string>('/layout/images/6e45w3q4_-1-.gif');

    useEffect(() => {
        setRandomLoadingGif(getRandomLoadingGif());
    }, []);

    // study-run 앱 웹뷰(?app=1)로 접근한 경우: 앱 자체 스톱워치를 쓰므로 웹 스톱워치 숨김
    const [isInApp, setIsInApp] = useState(false);
    useEffect(() => {
        try {
            if (new URLSearchParams(window.location.search).get('app') === '1') {
                sessionStorage.setItem('in_study_run_app', '1');
            }
            setIsInApp(sessionStorage.getItem('in_study_run_app') === '1');
        } catch {
            /* 접근 불가 시 웹 모드로 동작 */
        }
    }, []);

    // 최고 순위 계산 (1~3위)
    const highestRank = useMemo(() => {
        let best = 999;
        if (globalRank > 0 && globalRank <= 3) best = Math.min(best, globalRank);
        if (classRanks) {
            for (const rank of Object.values(classRanks)) {
                if (rank > 0 && rank <= 3) best = Math.min(best, rank);
            }
        }
        return best === 999 ? 0 : best;
    }, [globalRank, classRanks]);

    // 사용 가능한 프로필 아이콘 목록 (신규 74종 + 기본 17종 + 랭커 스페셜)
    const profileIcons = useMemo(() => {
        return getFullProfileIcons(highestRank);
    }, [highestRank]);
    const finalStudentId = studentAuthData?.studentId;

    useEffect(() => {
        setProfileImage(studentAuthData?.profile || '/icons/profiles/profile16.JPG');
    }, [finalStudentId]);

    const handleProfileChange = (imgUrl: string) => {
        setProfileImage(imgUrl);
        http.post(
            '/choiMath/student/updateStudent',
            { studentId: finalStudentId, profile: imgUrl },
            { disableLoading: true }
        );
        setShowProfileDialog(false);
    };

    const finalName = studentAuthData?.name;
    const finalPhone = studentAuthData?.phoneNumber;
    const finalSchool = studentAuthData?.school;
    const finalGrade = studentAuthData?.grade;

    useEffect(() => {
        if (finalStudentId) {
            fetchStudentStats();
        } else {
            setLoading(false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [finalStudentId, currentDate]);

    const attendanceRate = useMemo(() => {
        if (!chartData.classesAttendance || chartData.classesAttendance.length === 0) return 0;

        const totalAtt =
            chartData.classesAttendance.find((h: any) => h.className === '총 출석현황') ||
            chartData.classesAttendance[0];

        if (totalAtt) {
            const [present, absent, late] = totalAtt.attData.datasets[0].data;
            const total = present + absent + late;
            return total > 0 ? Math.round((present / total) * 100) : 0;
        }
        return 0;
    }, [chartData]);

    const aiComment = useMemo(() => {
        if (!stats) return '학습 데이터를 분석 중입니다...';

        let hwAvg = 0;
        if (chartData.classesHomework && chartData.classesHomework.length > 0) {
            const totalHw =
                chartData.classesHomework.find((h: any) => h.className === '총 달성률') || chartData.classesHomework[0];
            hwAvg = totalHw?.avgScore || 0;
        }

        const rate = attendanceRate / 100;
        const praise = stats.totalPraiseCnt || 0;

        if (rate === 0 && hwAvg === 0 && praise === 0) {
            return '아직 분석할 학업 데이터가 충분하지 않습니다. 앞으로의 활약을 기대합니다! 🌱';
        }

        const getRandom = (arr: string[]) => arr[Math.floor(Math.random() * arr.length)];
        let comments: string[] = [];

        const { attendance, homework, praise: praiseComments } = AI_STUDENT_COMMENTS;

        if (rate >= 0.95) comments.push(getRandom(attendance.high));
        else if (rate >= 0.8) comments.push(getRandom(attendance.mid));
        else comments.push(getRandom(attendance.low));

        if (hwAvg >= 90) comments.push(getRandom(homework.high));
        else if (hwAvg >= 70) comments.push(getRandom(homework.mid));
        else comments.push(getRandom(homework.low));

        if (praise >= 10) comments.push(getRandom(praiseComments.high));
        else if (praise >= 3) comments.push(getRandom(praiseComments.mid));
        else comments.push(getRandom(praiseComments.low));

        return comments.join(' ');
    }, [stats, chartData, attendanceRate]);

    const fetchStudentStats = async () => {
        try {
            const params = {
                dateFrom: currentDate.startOf('month').format('YYYYMMDD'),
                dateTo: currentDate.endOf('month').format('YYYYMMDD')
            };

            const [praiseRes, studentRes, classRes] = await Promise.all([
                http.get('/choiMath/attendance/getPraiseStatistics', { params: { ...params, excludeClosed: 'true' } }),
                http.post('/choiMath/student/verifyStudent', {
                    name: finalName,
                    phoneNumber: finalPhone
                }),
                http.get('/choiMath/student/myClasses', {
                    params: { studentId: finalStudentId },
                    disableLoading: true
                })
            ]);

            const allData = praiseRes.data || [];
            const myClassesData = classRes.data || [];

            // 종강된 클래스 ID 추출
            const closedIds = new Set<string>(
                (Array.isArray(myClassesData) ? myClassesData : [])
                    .filter((c: any) => c.isClosed === true || c.status === '종강')
                    .map((c: any) => c.classId)
                    .filter(Boolean)
            );
            setClosedClassIds(closedIds);

            const isClassActive = (c: any) => !c.isClosed && c.status !== '종강' && !closedIds.has(c.classId);

            // 1. 종강된 수업 제외하여 점수 재계산
            const filteredAllData = allData.map((item: any) => {
                const activeClasses = (item.classes || []).filter(isClassActive);
                const activePraiseCnt = activeClasses.reduce((sum: number, c: any) => sum + (c.totalPraiseCnt || 0), 0);
                return { ...item, classes: activeClasses, totalPraiseCnt: activePraiseCnt };
            });

            // 2. 점수가 1개 이상인 학생만 먼저 걸러냅니다.
            const activeData = filteredAllData.filter((item: any) => (item.totalPraiseCnt || 0) > 0);

            // 3. 점수 내림차순 정렬
            const sortedData = [...activeData].sort(
                (a: any, b: any) => (b.totalPraiseCnt || 0) - (a.totalPraiseCnt || 0)
            );

            // 4. 공동 순위 부여 (1, 2, 2, 4...)
            let currentRank = 0;
            let lastPraiseCnt = -1;

            const rankedData = sortedData.map((item: any, index: number) => {
                if (item.totalPraiseCnt !== lastPraiseCnt) {
                    currentRank = index + 1;
                }
                lastPraiseCnt = item.totalPraiseCnt;

                return { ...item, rank: currentRank };
            });

            // 5. 최종적으로 3등 이내인 학생들만 추출
            const topRankers = rankedData.filter((item) => item.rank <= 3);

            setPraiseTopRankers(topRankers);

            // 전체 통계(allData)에서 본인 데이터 직접 추출 (불필요한 중복 API 호출 1회 제거)
            const rawMyData = allData.find((item: any) => item.studentId === finalStudentId) || {};
            // 종강된 수업 제외한 myData
            const myActiveClasses = (rawMyData.classes || []).filter(isClassActive);
            const myActivePraiseCnt = myActiveClasses.reduce((sum: number, c: any) => sum + (c.totalPraiseCnt || 0), 0);
            const myData = { ...rawMyData, classes: myActiveClasses, totalPraiseCnt: myActivePraiseCnt };

            const matchedStudent = studentRes.data;
            if (matchedStudent) {
                setStudentInfo({ school: matchedStudent.school, grade: matchedStudent.grade });
            }

            if (myData) {
                setStats(myData);

                // --- 전체 순위 계산 (0점 제외) ---
                const myGlobalScore = myData.totalPraiseCnt || 0;
                let gRank = 0; // 0점은 순위 없음
                if (myGlobalScore > 0) {
                    const allGlobalCounts = filteredAllData
                        .map((s: any) => s.totalPraiseCnt || 0)
                        .filter((score: number) => score > 0) // 0점 제외
                        .sort((a: number, b: number) => b - a);
                    gRank = allGlobalCounts.indexOf(myGlobalScore) + 1;
                }
                setGlobalRank(gRank);

                // --- 클래스별 순위 계산 (0점 제외, 종강된 클래스 제외) ---
                let cRanks: Record<string, number> = {};
                if (myData.classes && myData.classes.length > 0) {
                    myData.classes.forEach((myClass: any) => {
                        const classId = myClass.classId;
                        const myClassScore = myClass.attendance?.filter((a: any) => a.praise).length || 0;

                        let classRank = 0; // 0점은 순위 없음
                        if (myClassScore > 0) {
                            const allClassCounts = filteredAllData
                                .map((s: any) => {
                                    const c = s.classes?.find((cls: any) => cls.classId === classId);
                                    return c?.attendance?.filter((a: any) => a.praise).length || 0;
                                })
                                .filter((score: number) => score > 0) // 0점 제외
                                .sort((a: number, b: number) => b - a);

                            classRank = allClassCounts.indexOf(myClassScore) + 1;
                        }
                        cRanks[classId] = classRank;
                    });
                }
                setClassRanks(cRanks);

                prepareChartData(myData, closedIds);

                // 이미 조회한 myClassesData를 전달하여 중복 API 호출 방지
                fetchNotices(myData?.classes || [], myClassesData);
            } else {
                setStats(null);
                setGlobalRank(0);
            }
        } catch (error) {
            setStats(null);
            console.error('Fetch student stats error:', error);
        } finally {
            setLoading(false);
        }
    };

    const fetchNotices = async (studentClasses: any[] = [], prefetchedMyClasses?: any[]) => {
        try {
            const classIdsFromStats = (studentClasses || []).map((c) => c.classId).filter(Boolean);

            // 출석부 통계 외에 학생의 실제 전체 소속 클래스 조회 (출석부가 아직 없는 반도 포함)
            let actualClassIds = [...classIdsFromStats];
            try {
                // 이미 조회된 반 목록이 있다면 API 호출 생략
                let myClasses = prefetchedMyClasses;
                if (!myClasses || myClasses.length === 0) {
                    const classRes = await http.get('/choiMath/student/myClasses', {
                        params: { studentId: finalStudentId },
                        disableLoading: true
                    });
                    myClasses = classRes.data || [];
                }
                const matchedClassIds = (Array.isArray(myClasses) ? myClasses : [])
                    .map((c: any) => c.classId)
                    .filter(Boolean);
                actualClassIds = Array.from(new Set([...actualClassIds, ...matchedClassIds]));
            } catch (err) {
                console.error('Failed to fetch actual student classes:', err);
            }

            setAllStudentClassIds(actualClassIds);

            const res = await http.get('/choiMath/notice/list', {
                params: { isNotice: true },
                disableLoading: true
            });
            const allNotices = res.data || [];

            // 전체 공지(classIds가 비어있음) + 학생 소속 클래스 공지 포함
            const targetNotices = allNotices.filter((n: any) => {
                if (!n.classIds || n.classIds.length === 0) return true;
                return n.classIds.some((cid: string) => actualClassIds.includes(cid));
            });

            // 중요 공지(isImportant: true) 우선, 그 다음 작성일(createdDate) 최신순 정렬
            targetNotices.sort((a: any, b: any) => {
                const aImp = a.isImportant === true || a.isImportant === 'true' ? 1 : 0;
                const bImp = b.isImportant === true || b.isImportant === 'true' ? 1 : 0;
                if (aImp !== bImp) return bImp - aImp;
                return new Date(b.createdDate).getTime() - new Date(a.createdDate).getTime();
            });

            setNotices(targetNotices);
            return targetNotices;
        } catch (error) {
            console.error('Fetch notices error:', error);
            return [];
        }
    };

    useEffect(() => {
        if (noticeRefreshSignal > 0) {
            fetchNotices(stats?.classes || []).then((updatedNotices) => {
                if (updatedNotices.length > 0) {
                    const latest = updatedNotices[0];
                    // 실시간 신호가 오면 읽음 여부와 관계없이 혹은 최신 정보를 즉시 띄워줌
                    openModal({
                        id: 'noticeModal',
                        pData: {
                            notices: updatedNotices,
                            initialNoticeId: latest.noticeId,
                            studentClassIds: allStudentClassIds
                        }
                    });
                    setHasCheckedNotice(true);
                }
            });
        }
    }, [noticeRefreshSignal]);

    useEffect(() => {
        if (notices.length > 0 && !hasCheckedNotice) {
            const latest = notices[0];
            const isRead = localStorage.getItem(`notice_read_${latest.noticeId}`);

            if (!isRead) {
                openModal({
                    id: 'noticeModal',
                    pData: {
                        notices: notices,
                        initialNoticeId: latest.noticeId,
                        studentClassIds: allStudentClassIds
                    }
                });
            }
            setHasCheckedNotice(true);
        }
    }, [notices, hasCheckedNotice]);

    const unreadCount = useMemo(() => {
        if (typeof window === 'undefined') return 0;
        return notices.filter((n: any) => !localStorage.getItem(`notice_read_${n.noticeId}`)).length;
    }, [notices, noticeReadVersion]);

    const handleOpenNotice = async (noticeId?: string) => {
        await openModal({
            id: 'noticeModal',
            pData: {
                notices,
                initialNoticeId: noticeId,
                studentClassIds: allStudentClassIds
            }
        });
        setNoticeReadVersion((v) => v + 1);
    };

    const handleShowNotices = async () => {
        await handleOpenNotice();
    };

    const prepareChartData = (data: any, closedIds?: Set<string>) => {
        const classesHomework: { className: string; hwData: any; hwOptions: any; avgScore: number }[] = [];
        const classesAttendance: {
            className: string;
            attData: any;
            attOptions: any;
            total: number;
            percentage: number;
        }[] = [];

        let presentCount = 0;
        let absentCount = 0;
        let lateCount = 0;
        let totalHwSum = 0;
        let totalHwCount = 0;

        if (data.classes && data.classes.length > 0) {
            // 종강된 클래스 제외
            const activeClasses = (data.classes || []).filter((c: any) => {
                if (c.status === '종강' || c.isClosed) return false;
                if (closedIds && closedIds.has(c.classId)) return false;
                return true;
            });
            activeClasses.forEach((c: any) => {
                let classPresent = 0,
                    classAbsent = 0,
                    classLate = 0,
                    hwSum = 0,
                    hwCount = 0;

                c.attendance?.forEach((a: any) => {
                    if (a.status?.includes('present')) {
                        presentCount++;
                        classPresent++;
                    } else if (a.status?.includes('absent')) {
                        absentCount++;
                        classAbsent++;
                    } else if (a.status?.includes('late')) {
                        lateCount++;
                        classLate++;
                    }

                    if (a.status !== 'none' && a.homework !== undefined && a.homework !== null) {
                        hwSum += Number(a.homework);
                        hwCount++;
                        totalHwSum += Number(a.homework);
                        totalHwCount++;
                    }
                });

                const cTotalAtt = classPresent + classAbsent + classLate;
                if (c.className && cTotalAtt > 0) {
                    classesAttendance.push({
                        className: c.className,
                        attData: {
                            labels: ['출석', '결석', '지각'],
                            datasets: [
                                {
                                    data: [classPresent, classAbsent, classLate],
                                    backgroundColor: ['#4ade80', '#f87171', '#facc15'],
                                    borderWidth: 0
                                }
                            ]
                        },
                        attOptions: {
                            cutout: '70%',
                            layout: { padding: 0 },
                            maintainAspectRatio: false,
                            plugins: {
                                legend: { display: false },
                                tooltip: {
                                    position: 'nearest',
                                    yAlign: 'bottom',
                                    caretPadding: 10,
                                    displayColors: true,
                                    callbacks: { label: (ctx: any) => ` ${ctx.label}: ${ctx.raw}건` }
                                }
                            }
                        },
                        total: cTotalAtt,
                        percentage: Number(((classPresent / cTotalAtt) * 100).toFixed(1))
                    });
                }

                if (c.className && hwCount > 0) {
                    const avg = Number((hwSum / hwCount).toFixed(1));
                    classesHomework.push({
                        className: c.className,
                        hwData: {
                            labels: ['완료', '미완료'],
                            datasets: [
                                {
                                    data: [avg, 100 - avg],
                                    backgroundColor: ['#3b82f6', '#e2e8f0'],
                                    hoverBackgroundColor: ['#60a5fa', '#cbd5e1'],
                                    borderWidth: 0
                                }
                            ]
                        },
                        hwOptions: {
                            cutout: '70%',
                            plugins: {
                                legend: { display: false },
                                tooltip: { callbacks: { label: (ctx: any) => ` ${ctx.label}: ${ctx.raw}%` } }
                            }
                        },
                        avgScore: avg
                    });
                }
            });
        }

        if (totalHwCount > 0) {
            const totalAvg = Number((totalHwSum / totalHwCount).toFixed(1));
            setTotalHomeworkAvg(totalAvg);
            classesHomework.push({
                className: '총 달성률',
                hwData: {
                    labels: ['완료', '미완료'],
                    datasets: [
                        {
                            data: [totalAvg, 100 - totalAvg],
                            backgroundColor: ['#6366f1', '#e2e8f0'],
                            hoverBackgroundColor: ['#818cf8', '#cbd5e1'],
                            borderWidth: 0
                        }
                    ]
                },
                hwOptions: {
                    cutout: '70%',
                    plugins: {
                        legend: { display: false },
                        tooltip: { callbacks: { label: (ctx: any) => ` ${ctx.label}: ${ctx.raw}%` } }
                    }
                },
                avgScore: totalAvg
            });
        } else {
            setTotalHomeworkAvg(0);
        }

        const totalAttendance = presentCount + absentCount + lateCount;
        if (totalAttendance > 0) {
            classesAttendance.push({
                className: '총 출석현황',
                attData: {
                    labels: ['출석', '결석', '지각'],
                    datasets: [
                        {
                            data: [presentCount, absentCount, lateCount],
                            backgroundColor: ['#14b8a6', '#ef4444', '#eab308'],
                            borderWidth: 0
                        }
                    ]
                },
                attOptions: {
                    cutout: '70%',
                    plugins: {
                        legend: { display: false },
                        tooltip: { callbacks: { label: (ctx: any) => ` ${ctx.label}: ${ctx.raw}건` } }
                    }
                },
                total: totalAttendance,
                percentage: Number(((presentCount / totalAttendance) * 100).toFixed(1))
            });
        }

        setChartData({ classesHomework, classesAttendance });
    };
    const handleLogout = async () => {
        try {
            await http.post('/choiMath/student/logout', {}, { disableLoading: true });
        } catch (e) {
            console.error('Logout request error:', e);
        }
        clearStudentAuth();
        window.location.reload();
    };

    const toggleDarkMode = () => {
        const isLight = layoutConfig.theme === 'lara-light-indigo';
        const newTheme = isLight ? 'lara-dark-indigo' : 'lara-light-indigo';
        const newColorScheme = isLight ? 'dark' : 'light';

        changeTheme?.(layoutConfig.theme, newTheme, 'theme-css', () => {
            setLayoutConfig((prevState) => ({ ...prevState, theme: newTheme, colorScheme: newColorScheme }));
        });
    };

    const getTrophy = (rank: number) => {
        const rankInfo = {
            1: { color: 'text-yellow-500', tooltip: '1위' },
            2: { color: 'text-gray-400', tooltip: '2위' },
            3: { color: 'text-orange-500', tooltip: '3위' }
        };

        if (rank >= 1 && rank <= 3) {
            const info = rankInfo[rank as 1 | 2 | 3];
            return <i className={`pi pi-trophy ${info.color} text-2xl trophy-icon`} data-pr-tooltip={info.tooltip} />;
        }
        return null;
    };

    const isTopRanker = useMemo(() => {
        if (globalRank > 0 && globalRank <= 3) return true;
        for (const rank of Object.values(classRanks)) {
            if (rank > 0 && rank <= 3) return true;
        }
        return false;
    }, [globalRank, classRanks]);

    useEffect(() => {
        if (highestRank > 0 && highestRank <= 3) {
            if (highestRank === 1) {
                setWinImage('/icons/profiles/profile_win2.png');
            } else if (highestRank === 2) {
                setWinImage('/icons/profiles/profile_win3.png');
            } else if (highestRank === 3) {
                setWinImage('/icons/profiles/profile_win.png');
            }
        } else {
            setWinImage('');
        }
    }, [highestRank]);

    useEffect(() => {
        const handlePopState = () => {
            if (showBadgePreview) {
                setShowBadgePreview(false);
            }
        };
        window.addEventListener('popstate', handlePopState);
        return () => window.removeEventListener('popstate', handlePopState);
    }, [showBadgePreview]);

    const openBadgePreview = (e: React.MouseEvent) => {
        e.stopPropagation();
        window.history.pushState({ popup: 'badgePreview' }, '');
        setShowBadgePreview(true);
    };

    const closeBadgePreview = () => {
        setShowBadgePreview(false);
        if (window.history.state?.popup === 'badgePreview') {
            window.history.back();
        }
    };

    // 데이터가 아예 없을 때(최초 로딩 등)만 전체 스피너를 보여주고,
    // 데이터가 있는 상태에서 갱신할 때는 globalLoadingBar가 처리하도록 합니다.
    if (loading && !stats) {
        return (
            <div className="flex flex-column justify-content-center align-items-center min-h-screen gap-3">
                <img
                    src={randomLoadingGif}
                    alt="Loading..."
                    style={{
                        width: '140px',
                        height: '140px',
                        imageRendering: 'pixelated',
                        objectFit: 'contain'
                    }}
                />
                <span className="text-500 font-bold text-sm">데이터를 불러오는 중...</span>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-transparent p-2 md:p-4 lg:p-6">
            <div className="max-w-7xl mx-auto">
                {/* 월 선택 UI */}
                <div className="flex align-items-center justify-content-center mb-4 gap-3">
                    <Button
                        icon="pi pi-chevron-left"
                        severity="secondary"
                        rounded
                        text
                        onClick={() => setCurrentDate((prev) => prev.subtract(1, 'month'))}
                    />
                    <div
                        className={`flex align-items-center gap-2 px-3 shadow-1 border-round-3xl ${
                            isDark ? 'surface-card' : 'bg-white'
                        }`}
                    >
                        <i className="pi pi-calendar text-primary text-xl ml-2"></i>
                        <Calendar
                            value={currentDate.toDate()}
                            onChange={(e) => e.value && setCurrentDate(dayjs(e.value as Date))}
                            view="month"
                            dateFormat="yy년 mm월"
                            inputClassName="border-none font-bold text-xl md:text-2xl text-900 bg-transparent text-center cursor-pointer p-2 w-full"
                            style={{ width: '170px' }}
                            readOnlyInput
                            locale="ko"
                            appendTo={'self'}
                            maxDate={new Date()}
                        />
                    </div>
                    <Button
                        icon="pi pi-chevron-right"
                        severity="secondary"
                        rounded
                        text
                        onClick={() => setCurrentDate((prev) => prev.add(1, 'month'))}
                        disabled={currentDate.isSame(dayjs(), 'month') || currentDate.isAfter(dayjs(), 'month')}
                    />
                    <Button
                        icon="pi pi-refresh"
                        severity="info"
                        rounded
                        text
                        onClick={() => setCurrentDate(dayjs())}
                        // tooltip="이번 달로 이동"
                    />
                    <Button
                        icon={isDark ? 'pi pi-sun' : 'pi pi-moon'}
                        severity="warning"
                        rounded
                        text
                        onClick={toggleDarkMode}
                        // tooltip={isDark ? '라이트 모드' : '다크 모드'}
                    />
                </div>

                <Card className="mb-5 shadow-1 border-round-2xl">
                    <div className="flex flex-column gap-3">
                        <div className="flex align-items-center gap-3 w-full">
                            <div className="relative">
                                <div
                                    className="w-4rem h-4rem flex-shrink-0 border-circle bg-blue-100 flex align-items-center justify-content-center cursor-pointer hover:shadow-2 transition-duration-200 overflow-hidden"
                                    onClick={handleOpenProfileDialog}
                                    title="프로필 변경"
                                >
                                    {profileImage ? (
                                        <img
                                            src={profileImage}
                                            alt="프로필"
                                            style={{
                                                width: '100%',
                                                height: '100%',
                                                objectFit: profileImage?.toLowerCase().endsWith('.gif')
                                                    ? 'contain'
                                                    : 'cover',
                                                imageRendering: profileImage?.toLowerCase().endsWith('.gif')
                                                    ? 'pixelated'
                                                    : 'auto'
                                            }}
                                        />
                                    ) : (
                                        <i className="pi pi-user text-blue-500 text-3xl"></i>
                                    )}
                                </div>
                                {/* 신규 프로필 알림 NEW 뱃지 (한 번 클릭하면 사라짐) */}
                                {!hasSeenProfileNew && (
                                    <span
                                        className="notice-badge-glow flex align-items-center justify-content-center text-white font-extrabold cursor-pointer hover:scale-110 transition-transform select-none"
                                        style={{
                                            position: 'absolute',
                                            top: '-4px',
                                            right: '-6px',
                                            minWidth: '22px',
                                            height: '18px',
                                            fontSize: '10px',
                                            background: 'linear-gradient(135deg, #ef4444, #dc2626)',
                                            borderRadius: '9px',
                                            padding: '0 5px',
                                            zIndex: 3,
                                            letterSpacing: '-0.5px',
                                            border: isDark ? '2px solid #1f2937' : '2px solid #ffffff',
                                            boxShadow: '0 2px 6px rgba(239, 68, 68, 0.45)'
                                        }}
                                        onClick={handleOpenProfileDialog}
                                        title="신규 프로필 추가! 클릭하여 변경"
                                    >
                                        NEW
                                    </span>
                                )}
                                {isTopRanker && winImage && (
                                    <>
                                        <div
                                            className={`absolute flex align-items-center justify-content-center border-circle shadow-2 overflow-hidden hover:shadow-4 transition-duration-200 ${
                                                isDark ? 'surface-card' : 'bg-white'
                                            }`}
                                            style={{
                                                width: '28px',
                                                height: '28px',
                                                bottom: '-4px',
                                                right: '-4px',
                                                zIndex: 2,
                                                padding: '2px',
                                                cursor: 'pointer'
                                            }}
                                            onClick={openBadgePreview}
                                            title="클릭하여 배지 확대"
                                        >
                                            <img
                                                src={winImage}
                                                alt="Special Badge"
                                                style={{
                                                    width: '100%',
                                                    height: '100%',
                                                    objectFit: 'cover',
                                                    borderRadius: '50%',
                                                    display: 'block'
                                                }}
                                            />
                                        </div>
                                        <Dialog
                                            visible={showBadgePreview}
                                            onHide={closeBadgePreview}
                                            dismissableMask
                                            showHeader={false}
                                            contentStyle={{
                                                padding: 0,
                                                backgroundColor: 'transparent',
                                                overflow: 'hidden'
                                            }}
                                            style={{ background: 'transparent', boxShadow: 'none', border: 'none' }}
                                        >
                                            <img
                                                src={winImage}
                                                alt="Special Badge Preview"
                                                style={{
                                                    width: '80vw',
                                                    maxWidth: '400px',
                                                    height: 'auto',
                                                    display: 'block',
                                                    margin: '0 auto',
                                                    filter: 'drop-shadow(0px 10px 20px rgba(0,0,0,0.5))'
                                                }}
                                            />
                                        </Dialog>
                                    </>
                                )}
                            </div>
                            <div className="flex-1 min-w-0">
                                <div className="flex align-items-center gap-2 flex-wrap">
                                    <h1 className="text-xl md:text-3xl font-bold m-0 text-900 white-space-nowrap">
                                        {finalName} 학생
                                    </h1>
                                    {getTrophy(globalRank)}
                                    <div className="flex align-items-center gap-1 flex-wrap">
                                        {(studentInfo.grade || finalGrade) &&
                                            (() => {
                                                const gradeVal = String(studentInfo.grade || finalGrade);
                                                const displayGrade = gradeVal.includes('학년')
                                                    ? gradeVal
                                                    : `${gradeVal}학년`;
                                                return (
                                                    <Tag
                                                        value={displayGrade}
                                                        className={`text-xs md:text-sm px-2 py-1 md:px-3 md:py-2 border-round-xl shadow-1 font-bold ${
                                                            displayGrade === '1학년'
                                                                ? 'bg-green-500'
                                                                : displayGrade === '2학년'
                                                                ? 'bg-indigo-500'
                                                                : displayGrade === '3학년'
                                                                ? 'bg-orange-500'
                                                                : 'bg-gray-500'
                                                        }`}
                                                        style={{
                                                            minWidth: '60px',
                                                            display: 'inline-flex',
                                                            justifyContent: 'center'
                                                        }}
                                                    />
                                                );
                                            })()}
                                        {(studentInfo.school || finalSchool) && (
                                            <Tag
                                                style={{
                                                    minWidth: '60px',
                                                    display: 'inline-flex',
                                                    justifyContent: 'center'
                                                }}
                                                value={studentInfo.school || finalSchool}
                                                severity="info"
                                                className="text-xs md:text-sm px-2 py-1 md:px-3 md:py-2 border-round-xl shadow-1 font-bold bg-blue-500"
                                            />
                                        )}
                                    </div>
                                    {!isInApp && (
                                        <Button
                                            icon="pi pi-sign-out"
                                            severity="secondary"
                                            text
                                            rounded
                                            aria-label="로그아웃"
                                            tooltip="로그아웃"
                                            tooltipOptions={{ position: 'bottom' }}
                                            onClick={handleLogout}
                                            className="hover:bg-gray-200"
                                        />
                                    )}
                                </div>
                                <div className="flex align-items-center gap-2 flex-wrap mt-1">
                                    <p className="text-500 m-0 text-sm md:text-base">칭찬 현황을 확인해보세요!</p>
                                    <style>{`
                                        @keyframes bell-swing {
                                            0%, 100% { transform: rotate(0deg); }
                                            10% { transform: rotate(14deg); }
                                            20% { transform: rotate(-14deg); }
                                            30% { transform: rotate(10deg); }
                                            40% { transform: rotate(-10deg); }
                                            50% { transform: rotate(6deg); }
                                            60% { transform: rotate(0deg); }
                                        }
                                        @keyframes glow-pulse {
                                            0% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.6); }
                                            70% { box-shadow: 0 0 0 8px rgba(239, 68, 68, 0); }
                                            100% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0); }
                                        }
                                        .bell-animated {
                                            display: inline-block;
                                            transform-origin: top center;
                                            animation: bell-swing 2s infinite ease-in-out;
                                        }
                                        .notice-btn-highlight {
                                            background: linear-gradient(135deg, rgba(239, 68, 68, 0.1), rgba(249, 115, 22, 0.15)) !important;
                                            border: 1.5px solid #ef4444 !important;
                                            color: #ef4444 !important;
                                        }
                                        .notice-badge-glow {
                                            animation: glow-pulse 1.8s infinite;
                                        }
                                    `}</style>
                                    <div className="relative" style={{ display: 'inline-flex' }}>
                                        <Button
                                            label="공지사항"
                                            icon={`pi pi-bell${
                                                unreadCount > 0 ? ' bell-animated text-red-500 font-bold' : ''
                                            }`}
                                            severity={unreadCount > 0 ? 'danger' : 'info'}
                                            className={`border-round-xl px-3 py-1 text-xs md:text-sm font-bold shadow-1 ${
                                                unreadCount > 0
                                                    ? 'notice-btn-highlight p-button-outlined'
                                                    : 'p-button-outlined'
                                            }`}
                                            style={{ height: '34px', minWidth: '95px' }}
                                            onClick={handleShowNotices}
                                        />
                                        {unreadCount > 0 && (
                                            <span
                                                className="notice-badge-glow flex align-items-center justify-content-center text-white font-extrabold"
                                                style={{
                                                    position: 'absolute',
                                                    top: '-6px',
                                                    right: '-6px',
                                                    minWidth: '20px',
                                                    height: '18px',
                                                    fontSize: '10px',
                                                    background: 'linear-gradient(135deg, #ef4444, #dc2626)',
                                                    borderRadius: '9px',
                                                    padding: '0 4px',
                                                    pointerEvents: 'none',
                                                    zIndex: 5,
                                                    letterSpacing: '-0.5px',
                                                    border: '2px solid #ffffff'
                                                }}
                                            >
                                                NEW
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* 📢 최근 공지사항 리스트 (최대 3개, 중요 공지 최우선) */}
                        {notices && notices.length > 0 && (
                            <div className="border-top-1 surface-border pt-3 mt-1">
                                <div className="flex align-items-center justify-content-between mb-2 px-1">
                                    <span className="font-bold text-xs md:text-sm text-800 flex align-items-center gap-2">
                                        <i className="pi pi-megaphone text-primary text-sm" />
                                        최근 공지사항
                                    </span>
                                    <Button
                                        label="전체보기"
                                        icon="pi pi-chevron-right"
                                        iconPos="right"
                                        text
                                        size="small"
                                        className="p-0 text-xs text-500 hover:text-primary font-semibold"
                                        onClick={handleShowNotices}
                                    />
                                </div>
                                <div className="flex flex-column gap-1 surface-50 border-round-xl p-2 md:p-3 border-1 surface-border">
                                    {notices.slice(0, 3).map((item: any) => {
                                        const isRead =
                                            typeof window !== 'undefined' &&
                                            localStorage.getItem(`notice_read_${item.noticeId}`);
                                        return (
                                            <div
                                                key={item.noticeId}
                                                onClick={() => handleOpenNotice(item.noticeId)}
                                                className="flex align-items-center justify-content-between py-2 px-2 border-round hover:surface-100 transition-colors cursor-pointer gap-2"
                                            >
                                                <div className="flex align-items-center gap-2 min-w-0 flex-1">
                                                    {item.isImportant === true || item.isImportant === 'true' ? (
                                                        <span
                                                            className="p-tag p-tag-danger text-xs flex-shrink-0 font-bold"
                                                            style={{
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center',
                                                                whiteSpace: 'nowrap',
                                                                padding: '0.25rem 0.5rem'
                                                            }}
                                                        >
                                                            <i className="pi pi-exclamation-circle mr-1" />
                                                            중요
                                                        </span>
                                                    ) : (
                                                        <span
                                                            className="p-tag p-tag-success text-xs flex-shrink-0 font-bold"
                                                            style={{
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center',
                                                                whiteSpace: 'nowrap',
                                                                padding: '0.25rem 0.5rem'
                                                            }}
                                                        >
                                                            <i className="pi pi-bell mr-1" />
                                                            공지
                                                        </span>
                                                    )}
                                                    {!isRead && (
                                                        <span
                                                            className="p-tag p-tag-danger text-xs flex-shrink-0 font-bold"
                                                            style={{
                                                                minWidth: '34px',
                                                                width: '34px',
                                                                display: 'inline-flex',
                                                                justifyContent: 'center',
                                                                whiteSpace: 'nowrap',
                                                                textAlign: 'center',
                                                                fontSize: '10px'
                                                            }}
                                                        >
                                                            NEW
                                                        </span>
                                                    )}
                                                    <span
                                                        className="font-medium text-xs md:text-sm text-900 line-clamp-1 hover:text-primary transition-colors"
                                                        title={item.title}
                                                    >
                                                        {item.title}
                                                    </span>
                                                </div>
                                                <span className="text-500 text-xs white-space-nowrap flex-shrink-0">
                                                    {dayjs(item.createdDate).format('MM.DD')}
                                                </span>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </div>
                </Card>

                {/* ⏱️ 순공시간 스톱워치 위젯 */}
                {!isInApp && <StudyStopwatchCard studentId={finalStudentId} studentName={finalName} />}

                {/* 🏆 월별 순공 랭킹 & 나의 순위 / TOP 3 (3등까지) */}
                <StudyRankingCard studentId={finalStudentId} studentName={finalName} currentMonth={currentDate} />

                {/* 프로필 선택 다이얼로그 */}
                <ProfileSelectionDialog
                    visible={showProfileDialog}
                    onHide={() => setShowProfileDialog(false)}
                    profileIcons={profileIcons}
                    profileImage={profileImage}
                    onProfileChange={handleProfileChange}
                />

                {stats && (
                    <AchievementCard
                        collapsed={true}
                        praiseTopRankers={praiseTopRankers}
                        totalPraiseCnt={stats.totalPraiseCnt || 0}
                        attendanceRate={attendanceRate}
                        totalHomeworkAvg={totalHomeworkAvg}
                        currentMonth={currentDate}
                    />
                )}

                {!stats ? (
                    <Card className="shadow-1 border-round-2xl">
                        <div className="flex flex-column justify-content-center align-items-center p-5">
                            <i className="pi pi-exclamation-circle text-orange-500 text-6xl mb-4"></i>
                            <h2 className="text-900 font-bold mb-2">데이터가 없습니다</h2>
                            <p className="text-600">
                                선택하신 월({currentDate.format('YYYY년 MM월')})에는 아직 기록이 없습니다.
                            </p>
                        </div>
                    </Card>
                ) : (
                    <>
                        {/* AI 학생 한줄평 영역 */}
                        <AIStudentComment
                            key={currentDate.format('YYYYMM')}
                            aiComment={aiComment}
                            isDataLoaded={Boolean(stats)}
                        />

                        {/* 학생 성취 하이라이트 */}
                        <StatsCardsRow
                            classes={stats.classes}
                            classRanks={classRanks}
                            totalPraiseCnt={stats.totalPraiseCnt || 0}
                            globalRank={globalRank}
                        />

                        {/* 클래스별 칭찬 및 출석 내역*/}
                        <DetailsTable
                            classes={stats.classes}
                            expandedRows={expandedRows}
                            onRowToggle={setExpandedRows}
                            classRanks={classRanks}
                        />

                        {/* 차트 영역*/}
                        <ChartsRow chartData={chartData} />

                        {/*주간 리포트 (REPORT) */}
                        <WeeklyReportList studentId={finalStudentId} />
                    </>
                )}
            </div>
        </div>
    );
};

export default withStudentAuth(StudentStatusContent);

export { StudentStatusContent };
