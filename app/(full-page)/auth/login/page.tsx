'use client';
import { useRouter } from 'next/navigation';
import React, { useContext, useState } from 'react';
import { Checkbox } from 'primereact/checkbox';
import { Button } from 'primereact/button';
import { Password } from 'primereact/password';
import { LayoutContext } from '../../../../layout/context/layoutcontext';
import { InputText } from 'primereact/inputtext';
import { classNames } from 'primereact/utils';
import useAuth from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { requestFcmToken } from '@/lib/firebase';
import { useHttp } from '@/util/axiosInstance';
const LoginPage = () => {
    const { login } = useAuth();
    const [password, setPassword] = useState('');
    const [email, setEmail] = useState('');
    const { layoutConfig } = useContext(LayoutContext);
    const { showToast } = useToast();
    const { post } = useHttp();

    const router = useRouter();
    const containerClassName = classNames(
        'surface-ground flex align-items-center justify-content-center min-h-screen min-w-screen overflow-hidden',
        { 'p-input-filled': layoutConfig.inputStyle === 'filled' }
    );

    // 한글 자판 위치를 영문 자판 위치로 매핑하는 함수
    const korToEng = (text: string) => {
        const cho = ['r', 'R', 's', 'e', 'E', 'f', 'a', 'q', 'Q', 't', 'T', 'd', 'w', 'W', 'c', 'z', 'x', 'v', 'g'];
        const jung = [
            'k',
            'o',
            'i',
            'O',
            'j',
            'p',
            'u',
            'P',
            'h',
            'hk',
            'ho',
            'hl',
            'y',
            'n',
            'nj',
            'np',
            'nl',
            'b',
            'm',
            'ml',
            'l'
        ];
        const jong = [
            '',
            'r',
            'R',
            'rt',
            's',
            'sw',
            'sg',
            'e',
            'f',
            'fr',
            'fa',
            'fq',
            'ft',
            'fx',
            'fv',
            'fg',
            'a',
            'q',
            'qt',
            't',
            'T',
            'd',
            'w',
            'c',
            'z',
            'x',
            'v',
            'g'
        ];
        const singleJamo: { [key: string]: string } = {
            ㄱ: 'r',
            ㄲ: 'R',
            ㄴ: 's',
            ㄷ: 'e',
            ㄸ: 'E',
            ㄹ: 'f',
            ㅁ: 'a',
            ㅂ: 'q',
            ㅃ: 'Q',
            ㅅ: 't',
            ㅆ: 'T',
            ㅇ: 'd',
            ㅈ: 'w',
            ㅉ: 'W',
            ㅊ: 'c',
            ㅋ: 'z',
            ㅌ: 'x',
            ㅍ: 'v',
            ㅎ: 'g',
            ㅏ: 'k',
            ㅐ: 'o',
            ㅑ: 'i',
            ㅒ: 'O',
            ㅓ: 'j',
            ㅔ: 'p',
            ㅕ: 'u',
            ㅖ: 'P',
            ㅗ: 'h',
            ㅘ: 'hk',
            ㅙ: 'ho',
            ㅚ: 'hl',
            ㅛ: 'y',
            ㅜ: 'n',
            ㅝ: 'nj',
            ㅞ: 'np',
            ㅟ: 'nl',
            ㅠ: 'b',
            ㅡ: 'm',
            ㅢ: 'ml',
            ㅣ: 'l'
        };

        let result = '';
        for (let i = 0; i < text.length; i++) {
            const code = text.charCodeAt(i);
            if (code >= 0xac00 && code <= 0xd7a3) {
                const base = code - 0xac00;
                const c = Math.floor(base / 28 / 21);
                const ju = Math.floor((base / 28) % 21);
                const jo = base % 28;
                result += cho[c] + jung[ju] + jong[jo];
            } else if (singleJamo[text[i]]) {
                result += singleJamo[text[i]];
            } else {
                result += text[i];
            }
        }
        return result;
    };

    const signIn = async () => {
        const res = await login({ userId: email, password: password });
        if (res) {
            // 로그인 성공 후 FCM 토큰 요청
            const token = await requestFcmToken();
            if (token) {
                try {
                    // 서버에 토큰 저장 요청 (API가 구현되어 있다고 가정)
                    await post('/db/saveToken', {
                        token,
                        type: process.env.NODE_ENV === 'development' ? 'debug' : 'release'
                    });
                } catch (error) {
                    console.error('Failed to update FCM token on server:', error);
                }
            }
            router.push('/admin');
        }
    };

    return (
        <div
            className={containerClassName}
            style={{ background: 'linear-gradient(160deg, var(--primary-50) 0%, var(--surface-ground) 55%, var(--primary-100) 100%)' }}
        >
            <div className="w-full px-3 py-5" style={{ maxWidth: '28rem' }}>
                <div className="surface-card shadow-4 overflow-hidden" style={{ borderRadius: '1.5rem' }}>
                    <div style={{ height: '6px', background: 'var(--primary-color)' }} />
                    <div className="px-4 py-6 sm:px-6">
                        <div className="text-center mb-6">
                            <h1 className="text-900 text-3xl font-bold white-space-nowrap m-0">출석부 관리시스템</h1>                        </div>

                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                signIn();
                            }}
                        >
                            <label htmlFor="email1" className="block text-700 font-medium mb-2">
                                아이디
                            </label>
                            <InputText
                                value={email}
                                id="email1"
                                type="text"
                                inputMode="text"
                                autoComplete="username"
                                placeholder="아이디를 입력하세요"
                                className="w-full p-3 mb-4"
                                onChange={(e) => setEmail(korToEng(e.target.value).replace(/[^a-zA-Z0-9_-]/g, ''))}
                            />

                            <label htmlFor="password1" className="block text-700 font-medium mb-2">
                                비밀번호
                            </label>
                            <Password
                                inputId="password1"
                                value={password}
                                onChange={(e) => setPassword(korToEng(e.target.value))}
                                pt={{
                                    input: { inputMode: 'latin', autoComplete: 'current-password' }
                                }}
                                placeholder="비밀번호를 입력하세요"
                                toggleMask
                                feedback={false}
                                className="login-password w-full mb-5"
                                inputClassName="w-full p-3"
                                maxLength={30}
                            ></Password>
                            <style>{`.login-password > div { width: 100%; }`}</style>

                            <Button label="로그인" type="submit" className="w-full p-3 text-lg" style={{ borderRadius: '0.75rem' }}></Button>
                        </form>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default LoginPage;
