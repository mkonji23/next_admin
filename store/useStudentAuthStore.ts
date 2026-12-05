'use client';

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import Cookies from 'js-cookie';

interface StudentAuthData {
    studentId?: string;
    name?: string;
    school?: string;
    grade?: string;
    phoneNumber?: string;
}

interface StudentAuthState {
    studentToken: string | null;
    studentAuthData: StudentAuthData | null;
    setStudentAuth: (token: string, data: StudentAuthData) => void;
    clearStudentAuth: () => void;
}

const useStudentAuthStore = create<StudentAuthState>()(
    persist(
        (set) => ({
            studentToken: null,
            studentAuthData: null,
            setStudentAuth: (token, data) => {
                set({ studentToken: token, studentAuthData: data });
                Cookies.set('x-student-log', token, {
                    expires: 14,
                    path: '/',
                    secure: process.env.NODE_ENV === 'production',
                    sameSite: 'Lax'
                });
            },
            clearStudentAuth: () => {
                set({ studentToken: null, studentAuthData: null });
                // study-run 앱 웹뷰에서 로그아웃/세션 만료된 경우 앱에 알려 앱도 로그아웃시킨다
                if (typeof window !== 'undefined') {
                    try {
                        (window as any).ReactNativeWebView?.postMessage(JSON.stringify({ type: 'LOGOUT' }));
                    } catch (e) {
                        console.error('Failed to notify app of logout:', e);
                    }
                }
                Cookies.remove('x-student-log', { path: '/' });
                Cookies.remove('x-student-log');
                if (typeof window !== 'undefined') {
                    try {
                        localStorage.removeItem('student-auth-storage');
                    } catch (e) {
                        console.error('Failed to clear student-auth-storage:', e);
                    }
                }
            }
        }),
        {
            name: 'student-auth-storage',
            storage: createJSONStorage(() => localStorage)
        }
    )
);

export default useStudentAuthStore;
