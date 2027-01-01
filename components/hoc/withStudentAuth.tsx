'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { InputText } from 'primereact/inputtext';
import { Button } from 'primereact/button';
import { Card } from 'primereact/card';
import { useHttp } from '@/util/axiosInstance';
import { Student } from '../modals/StudentModal';
import { useToast } from '@/hooks/useToast';
import { Password } from 'primereact/password';
import useStudentAuthStore from '@/store/useStudentAuthStore';
import { LayoutContext } from '@/layout/context/layoutcontext';
import { useContext } from 'react';
import { requestFcmToken } from '@/lib/firebase';
import Cookies from 'js-cookie';

export interface StudentAuthData {
    studentId?: string;
    name?: string;
    school?: string;
    grade?: string;
    phoneNumber?: string;
    profile?: string;
}

// study-run 웹 버전이 이 페이지를 iframe 으로 띄우는 오리진 (토큰 수신 허용 목록)
const STUDY_RUN_ORIGINS = ['http://localhost:8081', 'http://127.0.0.1:8081'];

const withStudentAuth = <P extends object>(
    WrappedComponent: React.ComponentType<P & { studentAuthData: StudentAuthData }>
) => {
    const StudentAuthProtectedComponent = (props: P) => {
        const http = useHttp();
        const { showToast } = useToast();
        const {
            setStudentAuth,
            studentAuthData: storedStudentAuthData,
            studentToken,
            clearStudentAuth
        } = useStudentAuthStore();
        const { layoutConfig } = useContext(LayoutContext);
        const isDark = layoutConfig.colorScheme === 'dark';

        const [mounted, setMounted] = useState(false);

        // State management for login card
        const [authState, setAuthState] = useState<'INITIAL' | 'PASSWORD_VERIFY' | 'PASSWORD_CREATE'>('INITIAL');
        const [foundStudent, setFoundStudent] = useState<Student | null>(null);
        const [password, setPassword] = useState('');

        const [name, setName] = useState('');
        const [phone, setPhone] = useState('');
        const [error, setError] = useState('');
        const [loading, setLoading] = useState(false);

        const nameInputRef = useRef<HTMLInputElement>(null);
        const phoneInputRef = useRef<HTMLInputElement>(null);
        const passwordInputRef = useRef<HTMLInputElement>(null);
        const [target, setTarget] = useState<'student' | 'parent' | ''>('');

        useEffect(() => {
            setMounted(true);
        }, []);

        // study-run 웹(iframe)에서 전달한 로그인 토큰을 받아 재로그인 없이 진입
        useEffect(() => {
            if (window.parent === window) return;
            const handleMessage = (e: MessageEvent) => {
                if (e.source !== window.parent || !STUDY_RUN_ORIGINS.includes(e.origin)) return;
                const { type, token, student } = e.data || {};
                if (type === 'STUDY_RUN_AUTH' && typeof token === 'string' && student?.studentId) {
                    setStudentAuth(token, student);
                }
            };
            window.addEventListener('message', handleMessage);
            // 준비 완료 알림 (민감 정보 없음)
            window.parent.postMessage({ type: 'STUDY_RUN_READY' }, '*');
            return () => window.removeEventListener('message', handleMessage);
        }, [setStudentAuth]);

        // 쿠키에 학생 토큰이 없고 스토어에 유효한 토큰이 있으면 쿠키 복구
        useEffect(() => {
            if (mounted && studentToken && studentToken !== 'undefined' && studentToken !== 'null') {
                if (!Cookies.get('x-student-log')) {
                    Cookies.set('x-student-log', studentToken, {
                        expires: 14,
                        path: '/',
                        secure: process.env.NODE_ENV === 'production',
                        sameSite: 'Lax'
                    });
                }
            }
        }, [mounted, studentToken]);

        // 잘못된 형태의 토큰이나 인증 데이터 정리
        useEffect(() => {
            if (mounted) {
                if (
                    !studentToken ||
                    studentToken === 'undefined' ||
                    studentToken === 'null' ||
                    !storedStudentAuthData ||
                    !storedStudentAuthData.studentId
                ) {
                    if (studentToken || storedStudentAuthData) {
                        clearStudentAuth();
                    }
                }
            }
        }, [mounted, studentToken, storedStudentAuthData, clearStudentAuth]);

        // 토큰 및 필수 학생 정보가 모두 존재해야 인증된 것으로 판단
        const isAuthorized = Boolean(
            mounted &&
                studentToken &&
                studentToken !== 'undefined' &&
                studentToken !== 'null' &&
                storedStudentAuthData &&
                storedStudentAuthData.studentId
        );

        // 인증이 해제되거나 토큰이 없으면 로그인 폼 상태를 초기화
        useEffect(() => {
            if (!isAuthorized) {
                setAuthState('INITIAL');
                setPassword('');
                setFoundStudent(null);
                setError('');
            }
        }, [isAuthorized]);

        // 🔒 [토큰 헬스체크] 기존에 브라우저를 띄워두었다가 다시 들어왔을 때(탭 복귀, 화면 켬 등)
        // 불필요한 빈번한 API 호출을 차단하기 위해 JWT 만료 시간을 1차 로컬 검사하고, 쿨타임을 5분으로 적용
        const isCheckingAuthRef = useRef<boolean>(false);
        const lastAuthCheckTimeRef = useRef<number>(0);

        const checkTokenHealth = useCallback(async () => {
            if (!studentToken || !storedStudentAuthData?.studentId) return;

            const now = Date.now();
            // 5분 이내 중복 호출 방지 및 현재 요청 진행 중인 경우 스킵
            if (isCheckingAuthRef.current || now - lastAuthCheckTimeRef.current < 300000) {
                return;
            }

            // 1. JWT 클라이언트 파싱 검사: 만료 시간이 5분 이상 남아있다면 서버 호출 스킵
            try {
                const tokenParts = studentToken.split('.');
                if (tokenParts.length === 3) {
                    const payloadStr = atob(tokenParts[1].replace(/-/g, '+').replace(/_/g, '/'));
                    const payload = JSON.parse(payloadStr);
                    if (payload.exp && payload.exp * 1000 > now + 300000) {
                        lastAuthCheckTimeRef.current = now;
                        return;
                    }
                }
            } catch (_) {}

            isCheckingAuthRef.current = true;
            lastAuthCheckTimeRef.current = now;

            try {
                // 기존 학생 수강 클래스 조회 API를 가벼운 헬스체크 용도로 호출
                await http.get('/choiMath/student/myClasses', {
                    params: { studentId: storedStudentAuthData.studentId },
                    disableLoading: true
                });
            } catch (err: any) {
                const isAuthError =
                    err?.response?.status === 401 ||
                    err === 'student session expired' ||
                    err?.response?.data?.error === 'jwt expired' ||
                    err?.response?.data?.message === 'jwt expired' ||
                    err?.response?.data?.error === 'Unauthorized';

                if (isAuthError) {
                    clearStudentAuth();
                    showToast({
                        severity: 'warn',
                        summary: '로그인 만료',
                        detail: '로그인 세션이 만료되었습니다. 다시 로그인해주세요.'
                    });
                }
            } finally {
                isCheckingAuthRef.current = false;
            }
        }, [studentToken, storedStudentAuthData?.studentId, http, clearStudentAuth, showToast]);

        // 브라우저 탭 복귀(visibilitychange, focus, pageshow) 및 마운트 시 헬스체크 등록
        useEffect(() => {
            if (!isAuthorized) return;

            // 1) 마운트 시 1회 확인
            checkTokenHealth();

            // 2) 브라우저 탭/화면 다시 들어왔을 때 감지
            const handleVisibilityChange = () => {
                if (document.visibilityState === 'visible') {
                    checkTokenHealth();
                }
            };

            const handleWindowFocus = () => {
                checkTokenHealth();
            };

            const handlePageShow = (e: PageTransitionEvent) => {
                // 뒤로가기/앞으로가기 캐시(bfcache) 복원 포함
                if (e.persisted || document.visibilityState === 'visible') {
                    checkTokenHealth();
                }
            };

            document.addEventListener('visibilitychange', handleVisibilityChange);
            window.addEventListener('focus', handleWindowFocus);
            window.addEventListener('pageshow', handlePageShow);

            return () => {
                document.removeEventListener('visibilitychange', handleVisibilityChange);
                window.removeEventListener('focus', handleWindowFocus);
                window.removeEventListener('pageshow', handlePageShow);
            };
        }, [isAuthorized, checkTokenHealth]);

        const handleVerify = async () => {
            if (!name.trim()) {
                setError('이름을 입력해주세요.');
                nameInputRef.current?.focus();
                return;
            }
            if (!phone.trim()) {
                setError('전화번호를 입력해주세요.');
                phoneInputRef.current?.focus();
                return;
            }

            setLoading(true);
            setError('');

            try {
                const cleanPhone = phone.trim().replace(/[^\d]/g, '');

                const res = await http.post('/choiMath/student/verifyStudent', {
                    name: name.trim(),
                    phoneNumber: cleanPhone
                });
                const students = res.data || {};
                if (students && students.studentId) {
                    setFoundStudent(students);
                    setPassword('');
                    setTarget(students.target);
                    if (students.target === 'parent') {
                        if (students?.hasParentSimplePassword) {
                            // 비밀번호 존재여부체크
                            setAuthState('PASSWORD_VERIFY'); // Transition to password verification
                        } else {
                            showToast({
                                severity: 'info',
                                summary: '비밀번호 생성 필요',
                                detail: '간편 비밀번호를 먼저 생성해주세요.'
                            });
                            setAuthState('PASSWORD_CREATE');
                        }
                    } else if (students.target === 'student') {
                        if (students?.hasSimplePassword) {
                            // 비밀번호 존재여부체크
                            setAuthState('PASSWORD_VERIFY'); // Transition to password verification
                        } else {
                            showToast({
                                severity: 'info',
                                summary: '비밀번호 생성 필요',
                                detail: '간편 비밀번호를 먼저 생성해주세요.'
                            });
                            setAuthState('PASSWORD_CREATE');
                        }
                    }
                } else {
                    setError('일치하는 학생 정보가 없습니다. 이름과 전화번호를 다시 확인해주세요.');
                }
            } catch (err: any) {
                console.error('Auth error:', err);
                setError('인증 처리 중 오류가 발생했습니다.');
            } finally {
                setLoading(false);
            }
        };

        const handlePasswordSubmit = async () => {
            if (!password) {
                setError('비밀번호를 입력해주세요.');
                passwordInputRef.current?.focus();
                return;
            }
            if (!foundStudent) {
                setError('학생 정보가 없습니다. 다시 시도해주세요.');
                setAuthState('INITIAL');
                return;
            }

            setLoading(true);
            setError('');

            try {
                const res = await http.post('/choiMath/student/verifyPassword', {
                    studentId: foundStudent.studentId,
                    password: password,
                    target: target
                });

                if (res.data.isValid) {
                    const { studentToken: newToken, student: studentData } = res.data;
                    setStudentAuth(newToken, studentData);
                    setFoundStudent(null);
                    setPassword('');

                    // FCM 토큰 요청 및 저장 로직 추가
                    try {
                        const token = await requestFcmToken();
                        if (token) {
                            await http.post('/db/saveToken', {
                                token,
                                type: process.env.NODE_ENV === 'development' ? 'debug' : 'release',
                                target: target,
                                name: studentData?.name,
                                school: studentData?.school,
                                grade: studentData?.grade,
                                studentId: studentData?.studentId
                            });
                        }
                    } catch (fcmError) {
                        console.error('Failed to handle FCM token for student:', fcmError);
                    }
                }
            } catch (err: any) {
                if (err === 'Invalid password') {
                    setError('비밀번호가 일치하지 않습니다.');
                } else {
                    setError('비밀번호 확인 중 오류가 발생했습니다.');
                }
            } finally {
                setLoading(false);
            }
        };

        const handlePasswordCreate = async () => {
            if (password.length !== 4 || !/^\d{4}$/.test(password)) {
                setError('비밀번호는 4자리 숫자로 입력해주세요.');
                return;
            }
            if (!foundStudent) {
                setError('학생 정보가 없습니다. 다시 시도해주세요.');
                setAuthState('INITIAL');
                return;
            }

            setLoading(true);
            setError('');

            try {
                await http.post('/choiMath/student/updatePassword', {
                    studentId: foundStudent.studentId,
                    simplePassword: password,
                    target: target,
                    // verifyStudent 응답으로 받은 1회성 설정 토큰 (본인 확인용)
                    setupToken: (foundStudent as any).setupToken
                });

                showToast({
                    severity: 'success',
                    summary: '비밀번호 생성 완료',
                    detail: '생성한 비밀번호로 다시 로그인해주세요.'
                });
                setAuthState('PASSWORD_VERIFY');
                setPassword('');
            } catch (err: any) {
                console.error('Password create error:', err);
                setError('비밀번호 생성 중 오류가 발생했습니다.');
            } finally {
                setLoading(false);
            }
        };

        if (isAuthorized && storedStudentAuthData) {
            return <WrappedComponent {...props} studentAuthData={storedStudentAuthData} />;
        }

        const renderInitial = () => (
            <div className="flex flex-column gap-3 mt-2">
                <div className="flex flex-column gap-2">
                    <label className="text-sm font-semibold text-color-secondary" htmlFor="nameInput">
                        이름
                    </label>
                    <div className="p-inputgroup">
                        <span className="p-inputgroup-addon surface-100 border-300 text-blue-500">
                            <i className="pi pi-user"></i>
                        </span>
                        <InputText
                            id="nameInput"
                            ref={nameInputRef}
                            placeholder="이름을 입력하세요"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && phoneInputRef.current?.focus()}
                            enterKeyHint="next"
                            className={`surface-border focus:border-blue-400 ${error ? 'p-invalid' : ''}`}
                            disabled={loading}
                        />
                    </div>
                </div>
                <div className="flex flex-column gap-2 mt-2">
                    <label className="text-sm font-semibold text-color-secondary" htmlFor="phoneInput">
                        전화번호
                    </label>
                    <div className="p-inputgroup">
                        <span className="p-inputgroup-addon surface-100 border-300 text-blue-500">
                            <i className="pi pi-mobile"></i>
                        </span>
                        <InputText
                            id="phoneInput"
                            ref={phoneInputRef}
                            placeholder="ex) 01012345678"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value.replace(/[^0-9]/g, ''))}
                            onKeyDown={(e) => e.key === 'Enter' && handleVerify()}
                            keyfilter="num"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            enterKeyHint="search"
                            className={`surface-border focus:border-blue-400 ${error ? 'p-invalid' : ''}`}
                            disabled={loading}
                        />
                    </div>
                </div>
                <Button
                    label={loading ? '확인 중...' : '조회하기'}
                    icon={loading ? 'pi pi-spin pi-spinner' : 'pi pi-check'}
                    onClick={handleVerify}
                    disabled={loading || !name || !phone}
                    className="w-full mt-4 p-3 font-bold border-round-xl shadow-2"
                />
            </div>
        );

        const renderPasswordVerify = () => (
            <div className="flex flex-column gap-3 mt-2">
                <div className="text-center">
                    {target === 'student' && (
                        <p className="text-lg font-bold text-blue-500">{foundStudent?.name}님, 안녕하세요!</p>
                    )}
                    {target === 'parent' && (
                        <p className="text-lg font-bold text-blue-500">{foundStudent?.name} 학부모님, 안녕하세요!</p>
                    )}
                </div>
                <div className="flex flex-column gap-2">
                    <label className="text-sm font-semibold text-color-secondary" htmlFor="passwordInput">
                        간편 비밀번호
                    </label>
                    <div className="p-inputgroup">
                        <span className="p-inputgroup-addon surface-100 border-300 text-blue-500">
                            <i className="pi pi-lock"></i>
                        </span>
                        <InputText
                            id="passwordInput"
                            ref={passwordInputRef}
                            type="password"
                            placeholder="비밀번호(숫자 4자리)를 입력하세요"
                            value={password}
                            onChange={(e) => setPassword(e.target.value.replace(/[^0-9]/g, '').slice(0, 4))}
                            onKeyDown={(e) => e.key === 'Enter' && handlePasswordSubmit()}
                            enterKeyHint="go"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            autoComplete="one-time-code"
                            keyfilter="num"
                            maxLength={4}
                            className={`surface-border focus:border-blue-400 ${error ? 'p-invalid' : ''}`}
                            disabled={loading}
                        />
                    </div>
                </div>
                <Button
                    label={loading ? '확인 중...' : '로그인'}
                    icon={loading ? 'pi pi-spin pi-spinner' : 'pi pi-sign-in'}
                    onClick={handlePasswordSubmit}
                    disabled={loading || !password}
                    className="w-full mt-4 p-3 font-bold border-round-xl shadow-2"
                />
            </div>
        );

        const renderPasswordCreate = () => (
            <div className="flex flex-column gap-3 mt-2">
                <div className="text-center">
                    <p className="text-lg font-bold text-green-500">첫 로그인입니다!</p>
                    <p className="text-sm text-color-secondary -mt-2">사용하실 4자리 비밀번호를 생성해주세요.</p>
                </div>
                <div className="flex flex-column gap-2">
                    <label className="text-sm font-semibold text-color-secondary" htmlFor="newPasswordInput">
                        새 간편 비밀번호 (4자리 숫자)
                    </label>
                    <div className="p-inputgroup">
                        <span className="p-inputgroup-addon surface-100 border-300 text-green-500">
                            <i className="pi pi-key"></i>
                        </span>
                        <Password
                            id="newPasswordInput"
                            type="password"
                            toggleMask
                            maxLength={4}
                            placeholder="숫자 4자리를 입력하세요"
                            value={password}
                            onChange={(e) => setPassword(e.target.value.replace(/[^0-9]/g, '').slice(0, 4))}
                            onKeyDown={(e) => e.key === 'Enter' && handlePasswordCreate()}
                            keyfilter="num"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            autoComplete="one-time-code"
                            enterKeyHint="done"
                            className={`surface-border focus:border-green-400 ${error ? 'p-invalid' : ''}`}
                            disabled={loading}
                            feedback={false}
                            pt={{
                                input: {
                                    inputMode: 'numeric',
                                    pattern: '[0-9]*',
                                    autoComplete: 'one-time-code'
                                }
                            }}
                        />
                    </div>
                </div>
                <Button
                    label={loading ? '저장 중...' : '비밀번호 생성 및 저장'}
                    icon={loading ? 'pi pi-spin pi-spinner' : 'pi pi-save'}
                    onClick={handlePasswordCreate}
                    disabled={loading || password.length !== 4}
                    className="w-full mt-4 p-3 font-bold border-round-xl shadow-2 p-button-success"
                />
            </div>
        );

        const renderContent = () => {
            switch (authState) {
                case 'INITIAL':
                    return renderInitial();
                case 'PASSWORD_VERIFY':
                    return renderPasswordVerify();
                case 'PASSWORD_CREATE':
                    return renderPasswordCreate();
                default:
                    return renderInitial();
            }
        };

        return (
            <div className="flex align-items-center justify-content-center min-h-screen p-3 surface-ground">
                <Card
                    style={{
                        width: '100%',
                        maxWidth: '400px',
                        borderRadius: '1.5rem',
                        boxShadow: '0 10px 30px rgba(0,0,0,0.05)'
                    }}
                    className="border-none"
                >
                    <div className="text-center mb-5 mt-3">
                        {/* 자물쇠 */}
                        {authState !== 'INITIAL' && <i className={`pi pi-lock text-primary text-5xl mb-3`}></i>}
                        {/* 로고 */}
                        {authState === 'INITIAL' && (
                            <img
                                src={isDark ? '/icons/logo_white.png' : '/icons/logo.png'}
                                alt="chocho"
                                height="90"
                                className="mr-0 lg:mr-2"
                            />
                        )}
                        <h2 className="text-2xl font-bold mb-2 text-color">
                            {authState === 'INITIAL' && '본인 확인'}
                            {authState === 'PASSWORD_VERIFY' && '비밀번호 확인'}
                            {authState === 'PASSWORD_CREATE' && '비밀번호 생성'}
                        </h2>
                        <p className="text-color-secondary m-0">
                            {authState === 'INITIAL' && '학생 본인 확인 후 조회가 가능합니다.'}
                            {authState === 'PASSWORD_VERIFY' && '안전한 접속을 위해 비밀번호를 입력해주세요.'}
                        </p>
                        <p className="text-red-600 font-bold m-0">
                            {authState === 'PASSWORD_VERIFY' && '비밀번호 분실시에는 관리자에게 문의하세요.'}
                        </p>
                    </div>
                    {renderContent()}
                    {error && (
                        <div className="p-message p-message-error p-message-sm p-2 mt-3 border-round-xl">
                            <span className="text-sm font-medium">{error}</span>
                        </div>
                    )}
                </Card>
            </div>
        );
    };

    StudentAuthProtectedComponent.displayName = `WithStudentAuth(${
        WrappedComponent.displayName || WrappedComponent.name || 'Component'
    })`;

    return StudentAuthProtectedComponent;
};

export default withStudentAuth;
