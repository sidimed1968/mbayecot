

import React, { useState, useEffect, useCallback, useMemo, createContext, useContext, useRef } from 'react';
import type { Chart } from 'chart.js';
import type { ActiveSection, AppData, DashboardStats, Language, Member, Payment, SystemUser, Transaction, UserRole, Permission, WhatsAppGroup, Settings } from './types';
import DataService, { WhatsAppService } from './services/apiService';
import { translations } from './services/translations';

// --- CONTEXTS ---
type AppContextType = {
  data: AppData;
  setData: React.Dispatch<React.SetStateAction<AppData>>;
  stats: DashboardStats;
  activeSection: ActiveSection;
  setActiveSection: (section: ActiveSection) => void;
  lang: Language;
  setLang: (lang: Language) => void;
  t: (key: string, options?: { [key: string]: string | number }) => string;
  showNotification: (message: string, type?: 'success' | 'error' | 'info') => void;
};

const AppContext = createContext<AppContextType | null>(null);
const useApp = () => {
    const context = useContext(AppContext);
    if (!context) throw new Error("useApp must be used within an AppProvider");
    return context;
};

type AuthContextType = {
  currentUser: SystemUser | null;
  login: (username: string, password: string) => boolean;
  logout: () => void;
  hasPermission: (permission: Permission) => boolean;
};
const AuthContext = createContext<AuthContextType | null>(null);
const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) throw new Error("useAuth must be used within an AuthProvider");
    return context;
}

// --- UTILITY HOOKS ---
const useDebounce = <T,>(value: T, delay: number): T => {
    const [debouncedValue, setDebouncedValue] = useState<T>(value);
    useEffect(() => {
        const handler = setTimeout(() => {
            setDebouncedValue(value);
        }, delay);
        return () => {
            clearTimeout(handler);
        };
    }, [value, delay]);
    return debouncedValue;
};


// --- UI COMPONENTS ---

const StatCard: React.FC<{ icon: string; label: string; value: string | number; color: string }> = ({ icon, label, value, color }) => (
    <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
        <div className="flex items-center justify-between">
            <div>
                <p className="text-sm text-gray-600 mb-1">{label}</p>
                <p className={`text-2xl font-bold text-gray-800`}>{value}</p>
            </div>
            <div className={`rounded-lg p-3 bg-${color}-100`}>
                <i className={`fas ${icon} text-${color}-600 text-xl`}></i>
            </div>
        </div>
    </div>
);


const ChartComponent: React.FC<{ chartId: string; type: 'line' | 'doughnut'; data: any; options: any; }> = ({ chartId, type, data, options }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const chartRef = useRef<Chart | null>(null);

    useEffect(() => {
        if (!canvasRef.current) return;
        const ctx = canvasRef.current.getContext('2d');
        if (!ctx) return;

        if (chartRef.current) {
            chartRef.current.destroy();
        }

        chartRef.current = new (window as any).Chart(ctx, {
            type,
            data,
            options,
        });

        return () => {
            chartRef.current?.destroy();
        };
    }, [type, data, options]);

    return <div style={{ height: '300px' }}><canvas ref={canvasRef} id={chartId}></canvas></div>;
};

const Modal: React.FC<{ isOpen: boolean; onClose: () => void; title: string; children: React.ReactNode; }> = ({ isOpen, onClose, title, children }) => {
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4" onClick={onClose}>
            <div className="bg-white rounded-lg shadow-xl w-full max-w-lg" onClick={e => e.stopPropagation()}>
                <div className="p-4 border-b flex justify-between items-center">
                    <h3 className="text-lg font-semibold">{title}</h3>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-2xl">&times;</button>
                </div>
                <div className="p-6 max-h-[80vh] overflow-y-auto">
                    {children}
                </div>
            </div>
        </div>
    );
};

// Reusable modal for creating/editing a member
const UserModal: React.FC<{isOpen: boolean; onClose: () => void; onSave: (data: {name: string, phone: string}) => void; user: Member | null}> = ({isOpen, onClose, onSave, user}) => {
    const {t} = useApp();
    const [name, setName] = useState(user?.name || '');
    const [phone, setPhone] = useState(user?.phone || '');
    
    useEffect(() => {
        setName(user?.name || '');
        setPhone(user?.phone || '');
    }, [user, isOpen]);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onSave({name, phone});
    }

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={user ? t('users.edit_member') : t('users.new_member')}>
            <form onSubmit={handleSubmit} className="space-y-4">
                 <div>
                    <label className="block text-sm font-medium text-gray-700">{t('common.name')}</label>
                    <input type="text" value={name} onChange={e => setName(e.target.value)} required className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
                </div>
                 <div>
                    <label className="block text-sm font-medium text-gray-700">{t('common.phone')}</label>
                    <input type="tel" value={phone} onChange={e => setPhone(e.target.value)} required className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
                </div>
                <div className="mt-6 flex justify-end gap-3">
                    <button type="button" onClick={onClose} className="bg-gray-200 text-gray-800 px-4 py-2 rounded-lg hover:bg-gray-300">{t('common.cancel')}</button>
                    <button type="submit" className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700">{t('common.save')}</button>
                </div>
            </form>
        </Modal>
    )
}

// --- PAGE COMPONENTS ---

const Dashboard: React.FC = () => {
    const { stats, t, data } = useApp();
    
    const evolutionChartData = {
        labels: stats.evolutionData.map(d => d.month),
        datasets: [{
            label: t('dashboard.evolution'),
            data: stats.evolutionData.map(d => d.amount),
            fill: false,
            borderColor: 'rgb(59, 130, 246)',
            tension: 0.1
        }]
    };
    
    const statusChartData = {
        labels: stats.statusData.map(d => d.name),
        datasets: [{
            label: t('dashboard.statusChart'),
            data: stats.statusData.map(d => d.value),
            backgroundColor: [
                'rgb(16, 185, 129)', // green
                'rgb(239, 68, 68)',  // red
                'rgb(249, 115, 22)' // orange
            ],
            hoverOffset: 4
        }]
    };

    return (
        <section id="dashboard-section">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
                <StatCard icon="fa-users" label={t('dashboard.totalMembers')} value={stats.totalMembers} color="blue" />
                <StatCard icon="fa-check-circle" label={t('dashboard.payingMembers')} value={stats.payingMembers} color="green" />
                <StatCard icon="fa-times-circle" label={t('dashboard.nonPayingMembers')} value={stats.nonPayingMembers} color="red" />
                <StatCard icon="fa-clock" label={t('dashboard.lateMembers')} value={stats.lateMembers} color="orange" />
                <StatCard icon="fa-euro-sign" label={t('dashboard.monthlyContributions')} value={`${stats.monthlyContributions} ${data.settings.currency}`} color="green" />
                <StatCard icon="fa-hourglass-half" label={t('dashboard.pending')} value={`${stats.pendingContributions} ${data.settings.currency}`} color="orange" />
                <div className="md:col-span-2">
                 <StatCard icon="fa-wallet" label={t('dashboard.treasury')} value={`${stats.totalTreasury} ${data.settings.currency}`} color="purple" />
                </div>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                 <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
                    <h3 className="text-lg font-semibold text-gray-800 mb-4">{t('dashboard.evolution')}</h3>
                    <ChartComponent chartId="contributionsChart" type="line" data={evolutionChartData} options={{ responsive: true, maintainAspectRatio: false }} />
                </div>
                 <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
                    <h3 className="text-lg font-semibold text-gray-800 mb-4">{t('dashboard.statusChart')}</h3>
                    <ChartComponent chartId="statusChart" type="doughnut" data={statusChartData} options={{ responsive: true, maintainAspectRatio: false }} />
                </div>
            </div>
        </section>
    );
};


const Cotisations: React.FC = () => {
    const { data, setData, t, showNotification, lang } = useApp();
    const { hasPermission } = useAuth();
    const [year, setYear] = useState(new Date().getFullYear());
    const [isPaymentModalOpen, setPaymentModalOpen] = useState(false);
    const [isNewContributorModalOpen, setNewContributorModalOpen] = useState(false);
    const [isUserModalOpen, setUserModalOpen] = useState(false);
    const [editingUser, setEditingUser] = useState<Member | null>(null);
    const [selectedPayment, setSelectedPayment] = useState<{ userId: string; month: number; year: number } | null>(null);
    const [searchTerm, setSearchTerm] = useState('');
    const debouncedSearchTerm = useDebounce(searchTerm, 300);

    const filteredMembers = useMemo(() => {
        if (!debouncedSearchTerm) {
            return data.members;
        }
        return data.members.filter(member =>
            member.name.toLowerCase().includes(debouncedSearchTerm.toLowerCase())
        );
    }, [data.members, debouncedSearchTerm]);

    const handleCellClick = (userId: string, month: number) => {
        if (!hasPermission('edit_cotisations')) return;
        setSelectedPayment({ userId, month, year });
        setPaymentModalOpen(true);
    };

    const handleSavePayment = (paymentData: { amount: number; date: string }) => {
        if (!selectedPayment) return;

        setData(prevData => {
            const existingPaymentIndex = prevData.payments.findIndex(p =>
                p.userId === selectedPayment.userId && p.year === selectedPayment.year && p.month === selectedPayment.month
            );

            let newPayments = [...prevData.payments];
            if (existingPaymentIndex > -1) {
                // Update existing
                const updatedPayment = { ...newPayments[existingPaymentIndex], ...paymentData };
                newPayments[existingPaymentIndex] = updatedPayment;
            } else {
                // Add new
                const newPayment: Payment = {
                    id: crypto.randomUUID(),
                    userId: selectedPayment.userId,
                    year: selectedPayment.year,
                    month: selectedPayment.month,
                    ...paymentData
                };
                newPayments.push(newPayment);
            }
            return { ...prevData, payments: newPayments };
        });
        showNotification(t('common.save'), 'success');
        setPaymentModalOpen(false);
    };
    
    const handleDeletePayment = () => {
        if (!selectedPayment) return;
        if (window.confirm(t('common.confirm_delete'))) {
            setData(prevData => ({
                ...prevData,
                payments: prevData.payments.filter(p => !(p.userId === selectedPayment.userId && p.year === selectedPayment.year && p.month === selectedPayment.month))
            }));
            showNotification(t('common.delete'), 'success');
            setPaymentModalOpen(false);
        }
    }

    const handleSaveNewContributor = (newData: { name: string; phone: string; date: string; year: number; months: number[] }) => {
        setData(prev => {
            const newMember: Member = {
                id: crypto.randomUUID(),
                name: newData.name,
                phone: newData.phone,
                joinDate: new Date(newData.date).toISOString(),
            };

            const newPayments: Payment[] = newData.months.map(month => ({
                id: crypto.randomUUID(),
                userId: newMember.id,
                year: newData.year,
                month: month,
                amount: prev.settings.monthlyFee,
                date: new Date(newData.date).toISOString(),
            }));

            return {
                ...prev,
                members: [...prev.members, newMember],
                payments: [...prev.payments, ...newPayments],
            };
        });
        showNotification(`${newData.name} ${t('common.add')}!`, 'success');
        setNewContributorModalOpen(false);
    };

    const handleSaveUser = (userData: { name: string; phone: string }) => {
        setData(prev => {
            if (editingUser) { // Update
                return { ...prev, members: prev.members.map(m => m.id === editingUser.id ? { ...m, ...userData } : m) };
            }
            return prev;
        });
        showNotification(t('common.save'), 'success');
        setUserModalOpen(false);
        setEditingUser(null);
    };
    
    const handleDeleteUser = (userId: string) => {
        if(window.confirm(t('common.confirm_delete'))) {
            setData(prev => ({
                ...prev,
                members: prev.members.filter(m => m.id !== userId),
                payments: prev.payments.filter(p => p.userId !== userId)
            }));
            showNotification(t('common.delete'), 'success');
        }
    }
    
    const handleImport = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const dataStr = e.target?.result;
                const workbook = (window as any).XLSX.read(dataStr, { type: 'binary' });
                const sheetName = workbook.SheetNames[0];
                const worksheet = workbook.Sheets[sheetName];
                const importedRows: any[] = (window as any).XLSX.utils.sheet_to_json(worksheet);

                const currentSelectedYear = year;
                const monthShort = translations[lang].month_short;
                const monthMap: { [key: string]: number } = {};
                monthShort.forEach((m, i) => monthMap[m.toLowerCase()] = i + 1);
                
                let membersNotFound: string[] = [];
                let updatedCount = 0;

                setData(prev => {
                    const paymentsCopy = [...prev.payments];
                    const nameHeader = t('common.name');

                    importedRows.forEach(row => {
                        const memberName = row[nameHeader];
                        const member = prev.members.find(m => m.name.toLowerCase() === memberName?.toLowerCase());

                        if (!member) {
                            if (memberName && !membersNotFound.includes(memberName)) {
                                membersNotFound.push(memberName);
                            }
                            return;
                        }

                        Object.keys(row).forEach(header => {
                            const monthNumber = monthMap[header.toLowerCase()];
                            if (monthNumber) {
                                const amount = Number(row[header]);
                                if (!isNaN(amount) && amount > 0) {
                                    const existingPaymentIndex = paymentsCopy.findIndex(p => 
                                        p.userId === member.id && p.year === currentSelectedYear && p.month === monthNumber
                                    );

                                    const paymentData = {
                                        amount,
                                        date: new Date().toISOString()
                                    };

                                    if (existingPaymentIndex > -1) {
                                        paymentsCopy[existingPaymentIndex] = { ...paymentsCopy[existingPaymentIndex], ...paymentData };
                                    } else {
                                        const newPayment: Payment = {
                                            id: crypto.randomUUID(),
                                            userId: member.id,
                                            year: currentSelectedYear,
                                            month: monthNumber,
                                            ...paymentData
                                        };
                                        paymentsCopy.push(newPayment);
                                    }
                                    updatedCount++;
                                }
                            }
                        });
                    });

                    if (membersNotFound.length > 0) {
                        showNotification(`Members not found: ${membersNotFound.join(', ')}`, 'error');
                    }
                    if (updatedCount > 0) {
                        showNotification(t('cotisations.import_success', { count: updatedCount }), 'success');
                    }

                    return { ...prev, payments: paymentsCopy };
                });

            } catch (error) {
                showNotification(t('cotisations.import_error'), 'error');
                console.error("Import Error:", error);
            } finally {
                if (event.target) {
                    event.target.value = '';
                }
            }
        };
        reader.readAsBinaryString(file);
    };

    const handleExport = (format: 'excel' | 'csv' | 'json') => {
        const monthHeaders = translations[lang].month_short;
        const dataToExport = data.members.map(member => {
            const row: { [key: string]: string | number } = {
                [t('common.name')]: member.name,
            };
            let total = 0;
            const memberPayments = data.payments.filter(p => p.userId === member.id && p.year === year);
    
            monthHeaders.forEach((monthName, index) => {
                const month = index + 1;
                const payment = memberPayments.find(p => p.month === month);
                const amount = payment ? payment.amount : 0;
                row[monthName] = amount;
                total += amount;
            });
            row[t('cotisations.total')] = total;
            return row;
        });

        if (format === 'json') {
            const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(JSON.stringify(dataToExport, null, 2))}`;
            const link = document.createElement("a");
            link.href = jsonString;
            link.download = `cotisations_${year}.json`;
            link.click();
        } else {
            const worksheet = (window as any).XLSX.utils.json_to_sheet(dataToExport);
            const workbook = { Sheets: { 'data': worksheet }, SheetNames: ['data'] };
            const fileType = format === 'excel' ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;charset=UTF-8' : 'text/csv;charset=utf-8;';
            const fileExtension = format === 'excel' ? '.xlsx' : '.csv';

            const excelBuffer = (window as any).XLSX.write(workbook, { bookType: format === 'excel' ? 'xlsx' : 'csv', type: 'array' });
            const dataBlob = new Blob([excelBuffer], { type: fileType });
            const url = URL.createObjectURL(dataBlob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `cotisations_${year}${fileExtension}`;
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 100);
        }
        showNotification(`${format.toUpperCase()} exported!`, 'success');
    };
    
    const years = [...new Set(data.payments.map(p => p.year))];
    if (!years.includes(new Date().getFullYear())) {
        years.push(new Date().getFullYear());
    }
    years.sort((a,b) => b-a);
    
    return (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100">
            <div className="p-6 border-b border-gray-200 flex flex-col md:flex-row justify-between items-center gap-4">
                 <div className="w-full md:w-auto flex-grow md:flex-grow-0">
                    <div className="relative">
                        <span className="absolute inset-y-0 ltr:left-0 rtl:right-0 flex items-center pl-3">
                            <i className="fas fa-search text-gray-400"></i>
                        </span>
                        <input
                            type="text"
                            placeholder={t('common.search')}
                            value={searchTerm}
                            onChange={e => setSearchTerm(e.target.value)}
                            className="w-full ltr:pl-10 rtl:pr-10 p-2 border border-gray-300 rounded-lg"
                        />
                    </div>
                </div>
                <div className="flex gap-3 flex-wrap justify-center">
                    <select value={year} onChange={e => setYear(parseInt(e.target.value))} className="px-3 py-2 border border-gray-300 rounded-lg">
                        {years.map(y => <option key={y} value={y}>{y}</option>)}
                    </select>
                    {hasPermission('edit_cotisations') && (
                         <button onClick={() => setNewContributorModalOpen(true)} className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-blue-700">
                           <i className="fas fa-plus ltr:mr-2 rtl:ml-2"></i>{t('cotisations.new_contributor')}
                         </button>
                    )}
                    {hasPermission('import_export_cotisations') && (
                        <>
                         <label className="bg-orange-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-orange-700 cursor-pointer">
                            <i className="fas fa-upload ltr:mr-2 rtl:ml-2"></i>{t('cotisations.import')}
                            <input type="file" className="hidden" accept=".xlsx, .xls, .csv" onChange={handleImport}/>
                         </label>
                         <div className="relative group">
                            <button className="bg-green-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-green-700">
                                <i className="fas fa-download ltr:mr-2 rtl:ml-2"></i>{t('cotisations.export')}
                            </button>
                            <div className="absolute ltr:right-0 rtl:left-0 mt-2 w-48 bg-white rounded-lg shadow-lg border hidden group-hover:block z-10">
                                <button onClick={() => handleExport('excel')} className="w-full text-left px-4 py-2 hover:bg-gray-100">{t('cotisations.export_excel')}</button>
                                <button onClick={() => handleExport('csv')} className="w-full text-left px-4 py-2 hover:bg-gray-100">{t('cotisations.export_csv')}</button>
                                <button onClick={() => handleExport('json')} className="w-full text-left px-4 py-2 hover:bg-gray-100">{t('cotisations.export_json')}</button>
                            </div>
                         </div>
                        </>
                    )}
                </div>
            </div>
            <div className="overflow-x-auto">
                <table className="w-full">
                    <thead className="bg-gray-50">
                        <tr>
                            <th className="px-6 py-3 ltr:text-left rtl:text-right text-xs font-medium text-gray-500 uppercase">{t('common.name')}</th>
                            <th className="px-6 py-3 ltr:text-left rtl:text-right text-xs font-medium text-gray-500 uppercase">{t('common.phone')}</th>
                            {translations[lang].month_short.map((month, i) => <th key={i} className="px-2 py-3 text-center text-xs font-medium text-gray-500 uppercase">{month}</th>)}
                            <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase">{t('cotisations.total')}</th>
                            {hasPermission('edit_users') && <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase">{t('common.actions')}</th>}
                        </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                         {filteredMembers.length > 0 ? (
                            filteredMembers.map(member => {
                                const memberPayments = data.payments.filter(p => p.userId === member.id && p.year === year);
                                const totalPaid = memberPayments.reduce((sum, p) => sum + p.amount, 0);
                                return (
                                    <tr key={member.id}>
                                        <td className="px-6 py-4 whitespace-nowrap">{member.name}</td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">{member.phone}</td>
                                        {Array.from({ length: 12 }, (_, i) => {
                                            const month = i + 1;
                                            const payment = memberPayments.find(p => p.month === month);
                                            return (
                                                <td key={month}
                                                    onClick={() => handleCellClick(member.id, month)}
                                                    className={`text-center py-4 cursor-pointer hover:bg-gray-100 ${payment ? (payment.amount >= data.settings.monthlyFee ? 'bg-green-50' : 'bg-orange-50') : ''}`}>
                                                    {payment ? <span className="text-green-700 font-semibold">{payment.amount}</span> : <span className="text-gray-400">-</span>}
                                                </td>
                                            );
                                        })}
                                        <td className="px-6 py-4 text-center font-bold">{totalPaid > 0 ? `${totalPaid} ${data.settings.currency}` : '-'}</td>
                                        {hasPermission('edit_users') && (
                                            <td className="px-6 py-4 whitespace-nowrap text-center text-sm">
                                                <button onClick={() => { setEditingUser(member); setUserModalOpen(true); }} className="text-blue-600 hover:text-blue-800 ltr:mr-4 rtl:ml-4" title={t('common.edit')}>
                                                    <i className="fas fa-edit"></i>
                                                </button>
                                                <button onClick={() => handleDeleteUser(member.id)} className="text-red-600 hover:text-red-800" title={t('common.delete')}>
                                                    <i className="fas fa-trash"></i>
                                                </button>
                                            </td>
                                        )}
                                    </tr>
                                );
                            })
                        ) : (
                            <tr>
                                <td colSpan={15 + (hasPermission('edit_users') ? 1 : 0)} className="text-center py-8 text-gray-500">
                                    {t('common.no_results')}
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
            {selectedPayment && 
                <PaymentModal 
                    isOpen={isPaymentModalOpen}
                    onClose={() => setPaymentModalOpen(false)}
                    paymentInfo={selectedPayment}
                    onSave={handleSavePayment}
                    onDelete={handleDeletePayment}
                />
            }
             <NewContributorModal
                isOpen={isNewContributorModalOpen}
                onClose={() => setNewContributorModalOpen(false)}
                onSave={handleSaveNewContributor}
                currentYear={year}
            />
             <UserModal 
                isOpen={isUserModalOpen} 
                onClose={() => setUserModalOpen(false)} 
                onSave={handleSaveUser} 
                user={editingUser} 
            />
        </div>
    );
};

const PaymentModal: React.FC<{isOpen: boolean; onClose: () => void; paymentInfo: {userId: string; month: number; year: number}; onSave: (data: {amount: number; date: string}) => void; onDelete: () => void}> = ({isOpen, onClose, paymentInfo, onSave, onDelete}) => {
    const {data, t, lang} = useApp();
    const member = data.members.find(m => m.id === paymentInfo.userId);
    const existingPayment = data.payments.find(p => p.userId === paymentInfo.userId && p.year === paymentInfo.year && p.month === paymentInfo.month);
    
    const [amount, setAmount] = useState(existingPayment?.amount || data.settings.monthlyFee);
    const [date, setDate] = useState(existingPayment?.date?.split('T')[0] || new Date().toISOString().split('T')[0]);
    
    useEffect(() => {
        setAmount(existingPayment?.amount || data.settings.monthlyFee);
        setDate(existingPayment?.date?.split('T')[0] || new Date().toISOString().split('T')[0]);
    }, [existingPayment, data.settings.monthlyFee, isOpen]);
    
    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onSave({ amount: Number(amount), date: new Date(date).toISOString() });
    }

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={`${t('cotisations.payment_for')} ${member?.name} - ${translations[lang].month[paymentInfo.month-1]} ${paymentInfo.year}`}>
            <form onSubmit={handleSubmit}>
                <div className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-700">{t('common.amount')}</label>
                        <input type="number" value={amount} onChange={e => setAmount(Number(e.target.value))} required className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
                    </div>
                     <div>
                        <label className="block text-sm font-medium text-gray-700">{t('common.date')}</label>
                        <input type="date" value={date} onChange={e => setDate(e.target.value)} required className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
                    </div>
                </div>
                 <div className="mt-6 flex justify-between">
                     <div>
                        {existingPayment && <button type="button" onClick={onDelete} className="bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700">{t('common.delete')}</button>}
                    </div>
                    <div className="flex gap-3">
                         <button type="button" onClick={onClose} className="bg-gray-200 text-gray-800 px-4 py-2 rounded-lg hover:bg-gray-300">{t('common.cancel')}</button>
                         <button type="submit" className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700">{t('common.save')}</button>
                    </div>
                 </div>
            </form>
        </Modal>
    )
}

const NewContributorModal: React.FC<{isOpen: boolean; onClose: () => void; onSave: (data: { name: string; phone: string; date: string; year: number; months: number[] }) => void; currentYear: number;}> = ({ isOpen, onClose, onSave, currentYear }) => {
    const { t, data, lang } = useApp();
    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
    const [selectedMonths, setSelectedMonths] = useState<number[]>([new Date().getMonth() + 1]);

    const handleMonthToggle = (month: number) => {
        setSelectedMonths(prev => prev.includes(month) ? prev.filter(m => m !== month) : [...prev, month]);
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (selectedMonths.length === 0) {
            alert("Veuillez sélectionner au moins un mois.");
            return;
        }
        onSave({ name, phone, date, year: currentYear, months: selectedMonths });
        // Reset form
        setName('');
        setPhone('');
        setSelectedMonths([new Date().getMonth() + 1]);
    };

    const totalAmount = selectedMonths.length * data.settings.monthlyFee;

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={t('cotisations.new_contributor')}>
            <form onSubmit={handleSubmit} className="space-y-6">
                <div>
                    <h4 className="text-md font-semibold border-b pb-2 mb-4">{t('cotisations.contributor_details')}</h4>
                    <div className="space-y-4">
                        <div>
                            <label className="block text-sm font-medium text-gray-700">{t('common.name')}</label>
                            <input type="text" value={name} onChange={e => setName(e.target.value)} required className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700">{t('common.phone')}</label>
                            <input type="tel" value={phone} onChange={e => setPhone(e.target.value)} required className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
                        </div>
                    </div>
                </div>
                <div>
                    <h4 className="text-md font-semibold border-b pb-2 mb-4">{t('cotisations.first_payment')}</h4>
                    <div className="space-y-4">
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">{`${t('users.select_months')} (${currentYear})`}</label>
                            <div className="grid grid-cols-3 md:grid-cols-4 gap-2">
                                {translations[lang].month.map((m, i) => (
                                    <button type="button" key={i} onClick={() => handleMonthToggle(i + 1)} className={`p-2 rounded text-sm border ${selectedMonths.includes(i + 1) ? 'bg-blue-600 text-white border-blue-600' : 'bg-white hover:bg-gray-100'}`}>{translations[lang].month_short[i]}</button>
                                ))}
                            </div>
                        </div>

                        <div className="pt-2">
                            <label className="block text-sm font-medium text-gray-700">{t('common.date')}</label>
                            <input type="date" value={date} onChange={e => setDate(e.target.value)} required className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
                        </div>

                         <div className="text-lg font-semibold text-gray-800 text-center p-2 bg-gray-50 rounded-lg">
                            {t('users.total_amount')}: {totalAmount.toFixed(2)} {data.settings.currency}
                        </div>
                    </div>
                </div>
                <div className="mt-6 flex justify-end gap-3">
                    <button type="button" onClick={onClose} className="bg-gray-200 text-gray-800 px-4 py-2 rounded-lg hover:bg-gray-300">{t('common.cancel')}</button>
                    <button type="submit" className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700">{t('common.add')}</button>
                </div>
            </form>
        </Modal>
    );
};


const Users: React.FC = () => {
    const { data, setData, t, showNotification } = useApp();
    const { hasPermission } = useAuth();
    const [isUserModalOpen, setUserModalOpen] = useState(false);
    const [isPaymentModalOpen, setPaymentModalOpen] = useState(false);
    const [editingUser, setEditingUser] = useState<Member | null>(null);
    const [userForPayment, setUserForPayment] = useState<Member | null>(null);

    const handleSaveUser = (userData: { name: string; phone: string }) => {
        setData(prev => {
            if (editingUser) { // Update
                return { ...prev, members: prev.members.map(m => m.id === editingUser.id ? { ...m, ...userData } : m) };
            } else { // Create
                const newUser: Member = { id: crypto.randomUUID(), ...userData, joinDate: new Date().toISOString() };
                return { ...prev, members: [...prev.members, newUser] };
            }
        });
        showNotification(t('common.save'), 'success');
        setUserModalOpen(false);
        setEditingUser(null);
    };
    
    const handleDeleteUser = (userId: string) => {
        if(window.confirm(t('common.confirm_delete'))) {
            setData(prev => ({
                ...prev,
                members: prev.members.filter(m => m.id !== userId),
                payments: prev.payments.filter(p => p.userId !== userId) // Also remove payments
            }));
            showNotification(t('common.delete'), 'success');
        }
    }

    const handleSaveBulkPayment = (userId: string, months: number[], date: string) => {
        const paymentsToAdd: Payment[] = months.map(month => ({
            id: crypto.randomUUID(),
            userId,
            year: new Date().getFullYear(),
            month,
            amount: data.settings.monthlyFee,
            date: new Date(date).toISOString()
        }));

        setData(prev => {
            const otherPayments = prev.payments.filter(p => !(p.userId === userId && p.year === new Date().getFullYear() && months.includes(p.month)));
            return { ...prev, payments: [...otherPayments, ...paymentsToAdd] };
        });
        showNotification(`${months.length} ${t('nav.cotisations')} ${t('common.add')}!`, 'success');
        setPaymentModalOpen(false);
    };

    return (
      <div className="bg-white rounded-xl shadow-sm border border-gray-100">
        <div className="p-6 border-b border-gray-200 flex justify-between items-center">
            <h3 className="text-lg font-semibold text-gray-800">{t('users.title')}</h3>
            {hasPermission('edit_users') && <button onClick={() => { setEditingUser(null); setUserModalOpen(true); }} className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-blue-700"><i className="fas fa-plus ltr:mr-2 rtl:ml-2"></i>{t('users.new_member')}</button>}
        </div>
        <div className="p-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {data.members.map(member => (
                <div key={member.id} className="bg-gray-50 p-4 rounded-lg border border-gray-200">
                    <h4 className="font-bold text-gray-800">{member.name}</h4>
                    <p className="text-sm text-gray-600"><i className="fas fa-phone ltr:mr-2 rtl:ml-2"></i>{member.phone}</p>
                    <p className="text-xs text-gray-500">{t('users.join_date')}: {new Date(member.joinDate).toLocaleDateString()}</p>
                    {hasPermission('edit_users') && (
                        <div className="mt-4 flex gap-2">
                           <button onClick={() => { setEditingUser(member); setUserModalOpen(true); }} className="text-xs bg-blue-100 text-blue-700 px-3 py-1 rounded hover:bg-blue-200">{t('common.edit')}</button>
                           <button onClick={() => handleDeleteUser(member.id)} className="text-xs bg-red-100 text-red-700 px-3 py-1 rounded hover:bg-red-200">{t('common.delete')}</button>
                           <button onClick={() => { setUserForPayment(member); setPaymentModalOpen(true); }} className="text-xs bg-green-100 text-green-700 px-3 py-1 rounded hover:bg-green-200">{t('cotisations.new_payment')}</button>
                        </div>
                    )}
                </div>
            ))}
        </div>
        
        <UserModal isOpen={isUserModalOpen} onClose={() => setUserModalOpen(false)} onSave={handleSaveUser} user={editingUser} />
        {isPaymentModalOpen && userForPayment && <BulkPaymentModal isOpen={isPaymentModalOpen} onClose={() => setPaymentModalOpen(false)} user={userForPayment} onSave={handleSaveBulkPayment} />}
      </div>
    );
};

const BulkPaymentModal: React.FC<{isOpen: boolean; onClose: () => void; user: Member; onSave: (userId: string, months: number[], date: string) => void}> = ({isOpen, onClose, user, onSave}) => {
    const {t, data, lang} = useApp();
    const [selectedMonths, setSelectedMonths] = useState<number[]>([]);
    const [date, setDate] = useState(new Date().toISOString().split('T')[0]);

    const handleMonthToggle = (month: number) => {
        setSelectedMonths(prev => prev.includes(month) ? prev.filter(m => m !== month) : [...prev, month]);
    }
    
    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if(selectedMonths.length === 0) return;
        onSave(user.id, selectedMonths, date);
    }
    
    const totalAmount = selectedMonths.length * data.settings.monthlyFee;

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={`${t('users.add_payment_for')} ${user.name}`}>
            <form onSubmit={handleSubmit}>
                <div className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">{t('users.select_months')}</label>
                        <div className="grid grid-cols-3 gap-2">
                            {translations[lang].month.map((monthName, i) => (
                                <button type="button" key={i} onClick={() => handleMonthToggle(i+1)} className={`p-2 rounded text-sm border ${selectedMonths.includes(i+1) ? 'bg-blue-600 text-white border-blue-600' : 'bg-white hover:bg-gray-50'}`}>
                                    {monthName}
                                </button>
                            ))}
                        </div>
                    </div>
                     <div>
                        <label className="block text-sm font-medium text-gray-700">{t('common.date')}</label>
                        <input type="date" value={date} onChange={e => setDate(e.target.value)} required className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
                    </div>
                    <div>
                        <h4 className="text-lg font-semibold">{t('users.total_amount')}: {totalAmount} {data.settings.currency}</h4>
                    </div>
                </div>
                 <div className="mt-6 flex justify-end gap-3">
                    <button type="button" onClick={onClose} className="bg-gray-200 text-gray-800 px-4 py-2 rounded-lg hover:bg-gray-300">{t('common.cancel')}</button>
                    <button type="submit" className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700">{t('common.save')}</button>
                </div>
            </form>
        </Modal>
    )
}

const Treasury: React.FC = () => {
    const { data, setData, t, showNotification } = useApp();
    const { hasPermission } = useAuth();
    const [isModalOpen, setModalOpen] = useState(false);
    const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);

    const handleSaveTransaction = (transData: Omit<Transaction, 'id'>) => {
        setData(prev => {
            if (editingTransaction) {
                return { ...prev, transactions: prev.transactions.map(t => t.id === editingTransaction.id ? { ...editingTransaction, ...transData } : t) };
            } else {
                const newTransaction: Transaction = { id: crypto.randomUUID(), ...transData };
                return { ...prev, transactions: [...prev.transactions, newTransaction].sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime()) };
            }
        });
        showNotification(t('common.save'), 'success');
        setModalOpen(false);
    };

    const handleDeleteTransaction = (id: string) => {
        if(window.confirm(t('common.confirm_delete'))) {
            setData(prev => ({ ...prev, transactions: prev.transactions.filter(t => t.id !== id) }));
             showNotification(t('common.delete'), 'success');
        }
    }
    
    const balance = data.transactions.reduce((acc, t) => acc + (t.type === 'entrée' ? t.amount : -t.amount), 0);
    const now = new Date();
    const monthlyIncome = data.transactions.filter(t => t.type === 'entrée' && new Date(t.date).getMonth() === now.getMonth() && new Date(t.date).getFullYear() === now.getFullYear()).reduce((sum, t) => sum + t.amount, 0);
    const monthlyExpenses = data.transactions.filter(t => t.type === 'sortie' && new Date(t.date).getMonth() === now.getMonth() && new Date(t.date).getFullYear() === now.getFullYear()).reduce((sum, t) => sum + t.amount, 0);

    return (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white rounded-xl shadow-sm border border-gray-100">
                 <div className="p-6 border-b border-gray-200 flex justify-between items-center">
                    <h3 className="text-lg font-semibold text-gray-800">{t('treasury.title')}</h3>
                    {hasPermission('edit_treasury') && <button onClick={() => {setEditingTransaction(null); setModalOpen(true)}} className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-blue-700"><i className="fas fa-plus ltr:mr-2 rtl:ml-2"></i>{t('treasury.new_transaction')}</button>}
                </div>
                <div className="p-6 space-y-3">
                    {data.transactions.map(trans => (
                        <div key={trans.id} className="flex justify-between items-center p-3 rounded-lg bg-gray-50">
                            <div>
                                <p className="font-semibold">{trans.description}</p>
                                <p className="text-sm text-gray-500">{new Date(trans.date).toLocaleDateString()}</p>
                            </div>
                            <div className="flex items-center gap-4">
                               <span className={`font-bold ${trans.type === 'entrée' ? 'text-green-600' : 'text-red-600'}`}>
                                 {trans.type === 'entrée' ? '+' : '-'} {trans.amount} {data.settings.currency}
                               </span>
                               {hasPermission('edit_treasury') && (
                                   <div>
                                       <button onClick={() => {setEditingTransaction(trans); setModalOpen(true)}} className="text-blue-500 hover:text-blue-700 ltr:mr-2 rtl:ml-2"><i className="fas fa-edit"></i></button>
                                       <button onClick={() => handleDeleteTransaction(trans.id)} className="text-red-500 hover:text-red-700"><i className="fas fa-trash"></i></button>
                                   </div>
                               )}
                            </div>
                        </div>
                    ))}
                </div>
            </div>
             <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 h-fit">
                <h3 className="text-lg font-semibold text-gray-800 mb-4">{t('treasury.current_balance')}</h3>
                 <p className="text-3xl font-bold text-green-600 mb-4">{balance.toFixed(2)} {data.settings.currency}</p>
                 <div className="space-y-2 text-sm">
                    <div className="flex justify-between"><span>{t('treasury.monthly_income')}</span><span className="text-blue-600">+{monthlyIncome.toFixed(2)}</span></div>
                    <div className="flex justify-between"><span>{t('treasury.monthly_expenses')}</span><span className="text-red-600">-{monthlyExpenses.toFixed(2)}</span></div>
                 </div>
            </div>
            {isModalOpen && <TransactionModal isOpen={isModalOpen} onClose={() => setModalOpen(false)} onSave={handleSaveTransaction} transaction={editingTransaction}/>}
        </div>
    );
};

const TransactionModal: React.FC<{isOpen: boolean; onClose: () => void; onSave: (data: Omit<Transaction, 'id'>) => void; transaction: Transaction | null}> = ({isOpen, onClose, onSave, transaction}) => {
    const {t} = useApp();
    const [description, setDescription] = useState(transaction?.description || '');
    const [amount, setAmount] = useState(transaction?.amount || 0);
    const [date, setDate] = useState(transaction?.date?.split('T')[0] || new Date().toISOString().split('T')[0]);
    const [type, setType] = useState<Transaction['type']>(transaction?.type || 'entrée');
    
    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onSave({ description, amount: Number(amount), date: new Date(date).toISOString(), type });
    }

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={transaction ? t('treasury.edit_transaction') : t('treasury.new_transaction')}>
            <form onSubmit={handleSubmit} className="space-y-4">
                 <div>
                    <label className="block text-sm font-medium text-gray-700">{t('common.description')}</label>
                    <input type="text" value={description} onChange={e => setDescription(e.target.value)} required className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
                </div>
                 <div>
                    <label className="block text-sm font-medium text-gray-700">{t('common.amount')}</label>
                    <input type="number" value={amount} onChange={e => setAmount(Number(e.target.value))} required className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
                </div>
                 <div>
                    <label className="block text-sm font-medium text-gray-700">{t('common.date')}</label>
                    <input type="date" value={date} onChange={e => setDate(e.target.value)} required className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
                </div>
                <div>
                    <label className="block text-sm font-medium text-gray-700">{t('treasury.type')}</label>
                    <select value={type} onChange={e => setType(e.target.value as any)} className="w-full px-3 py-2 border border-gray-300 rounded-lg">
                        <option value="entrée">{t('treasury.income')}</option>
                        <option value="sortie">{t('treasury.expense')}</option>
                    </select>
                </div>
                <div className="mt-6 flex justify-end gap-3">
                    <button type="button" onClick={onClose} className="bg-gray-200 text-gray-800 px-4 py-2 rounded-lg hover:bg-gray-300">{t('common.cancel')}</button>
                    <button type="submit" className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700">{t('common.save')}</button>
                </div>
            </form>
        </Modal>
    )
}


const WhatsAppMessages: React.FC = () => {
    const { data, t, lang, showNotification } = useApp();
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1;

    const handleLateReminders = () => {
        const latePayers = DataService.getLatePayersData(data.members, data.payments, data.settings, currentYear, currentMonth);
        if (latePayers.length === 0) {
            showNotification(t('whatsapp.no_late_payers'), 'info');
            return;
        }
        
        const groupNumber = prompt(`${t('whatsapp.send_group')}?\n${t('whatsapp.group_number')}`);
        if (groupNumber) {
            const monthNames = translations[lang].month;
            let message = `${t('whatsapp.reminder_late')}:\n\n`;
            latePayers.forEach(({user, lateMonths, totalDue}) => {
                const lateMonthsStr = lateMonths.map(m => monthNames[m-1]).join(', ');
                message += `• ${user.name}: ${lateMonthsStr} (${totalDue} ${data.settings.currency})\n`;
            });
            window.open(WhatsAppService.sendToGroup(groupNumber, message), '_blank');
        }
    };
    
    const handleCongratulations = () => {
        const fullPayers = DataService.getFullYearPayers(data.members, data.payments, currentYear);
        if (fullPayers.length === 0) {
            showNotification(t('whatsapp.no_full_payers'), 'info');
            return;
        }

        fullPayers.forEach((user, index) => {
            setTimeout(() => {
                window.open(WhatsAppService.sendCongratulations(user, currentYear), '_blank');
            }, index * 1000); // Stagger API calls
        });
    };
    
    const handleTreasuryUpdate = () => {
        const balance = data.transactions.reduce((acc, t) => acc + (t.type === 'entrée' ? t.amount : -t.amount), 0);
        const monthlyIncome = data.transactions.filter(t => t.type === 'entrée' && new Date(t.date).getMonth() === now.getMonth()).reduce((sum, t) => sum + t.amount, 0);
        const monthlyExpenses = data.transactions.filter(t => t.type === 'sortie' && new Date(t.date).getMonth() === now.getMonth()).reduce((sum, t) => sum + t.amount, 0);
        
        const groupNumber = prompt(`${t('whatsapp.group_number')}`);
        if(groupNumber) {
             window.open(WhatsAppService.shareTreasuryUpdate(groupNumber, balance, monthlyIncome, monthlyExpenses, data.settings.currency, lang), '_blank');
        }
    };

    return (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
                <h3 className="text-lg font-semibold text-gray-800 mb-2">{t('whatsapp.reminder_late')}</h3>
                <p className="text-sm text-gray-600 mb-4">{t('whatsapp.reminder_desc')}</p>
                <button onClick={handleLateReminders} className="w-full bg-orange-600 text-white px-4 py-2 rounded-lg hover:bg-orange-700">{t('whatsapp.send_group')}</button>
            </div>
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
                <h3 className="text-lg font-semibold text-gray-800 mb-2">{t('whatsapp.congratulations')}</h3>
                <p className="text-sm text-gray-600 mb-4">{t('whatsapp.congratulations_desc')}</p>
                <button onClick={handleCongratulations} className="w-full bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700">{t('whatsapp.send_individual')}</button>
            </div>
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 md:col-span-2">
                <h3 className="text-lg font-semibold text-gray-800 mb-2">{t('whatsapp.treasury_update')}</h3>
                <p className="text-sm text-gray-600 mb-4">{t('whatsapp.treasury_update_desc')}</p>
                <button onClick={handleTreasuryUpdate} className="w-full bg-purple-600 text-white px-4 py-2 rounded-lg hover:bg-purple-700">{t('whatsapp.send_group')}</button>
            </div>
        </div>
    );
}

const WhatsAppBroadcast: React.FC = () => {
    const { data, t, showNotification } = useApp();
    const [recipientType, setRecipientType] = useState<'all' | 'paying' | 'late' | 'custom'>('all');
    const [customRecipients, setCustomRecipients] = useState<string[]>([]);
    const [message, setMessage] = useState('');

    const handleRecipientToggle = (id: string) => {
        setCustomRecipients(prev => prev.includes(id) ? prev.filter(mId => mId !== id) : [...prev, id]);
    };

    const handleSendBroadcast = () => {
        let targets: Member[] = [];
        const now = new Date();
        
        switch(recipientType) {
            case 'all':
                targets = data.members;
                break;
            case 'late':
                const latePayerData = DataService.getLatePayersData(data.members, data.payments, data.settings, now.getFullYear(), now.getMonth() + 1);
                targets = latePayerData.map(d => d.user);
                break;
            case 'paying':
                const payingUserIds = new Set(data.payments.filter(p => p.year === now.getFullYear() && p.month === now.getMonth() + 1).map(p => p.userId));
                targets = data.members.filter(m => payingUserIds.has(m.id));
                break;
            case 'custom':
                targets = data.members.filter(m => customRecipients.includes(m.id));
                break;
        }

        if (targets.length === 0) {
            showNotification(t('common.no_results'), 'info');
            return;
        }
        if (!message.trim()) {
            showNotification(t('common.required_field'), 'error');
            return;
        }

        targets.forEach((member, index) => {
            setTimeout(() => {
                window.open(WhatsAppService.broadcastMessage(member.phone, message, member.name), '_blank');
            }, index * 1000);
        });
    };

    return (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
            <h3 className="text-lg font-semibold text-gray-800 mb-4">{t('whatsapp.broadcast_title')}</h3>
            <div className="space-y-6">
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">{t('whatsapp.recipients')}</label>
                    <div className="flex flex-wrap gap-4">
                        {(['all', 'paying', 'late', 'custom'] as const).map(type => (
                             <label key={type} className="flex items-center">
                                <input type="radio" name="recipients" value={type} checked={recipientType === type} onChange={() => setRecipientType(type)} className="ltr:mr-2 rtl:ml-2"/>
                                {t(`whatsapp.${type}_members` as any) || t('whatsapp.custom_selection')}
                             </label>
                        ))}
                    </div>
                </div>
                {recipientType === 'custom' && (
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">{t('whatsapp.select_members')}</label>
                        <div className="max-h-48 overflow-y-auto border border-gray-200 rounded-lg p-2 space-y-1">
                            {data.members.map(member => (
                                <label key={member.id} className="flex items-center p-1 hover:bg-gray-50 rounded">
                                    <input type="checkbox" checked={customRecipients.includes(member.id)} onChange={() => handleRecipientToggle(member.id)} className="ltr:mr-2 rtl:ml-2"/>
                                    {member.name}
                                </label>
                            ))}
                        </div>
                    </div>
                )}
                <div>
                     <label className="block text-sm font-medium text-gray-700 mb-2">{t('whatsapp.message')}</label>
                     <textarea value={message} onChange={e => setMessage(e.target.value)} rows={4} className="w-full p-2 border border-gray-300 rounded-lg" placeholder={t('whatsapp.message')}></textarea>
                     <p className="text-xs text-gray-500 mt-1">{t('whatsapp.placeholder_info')}</p>
                </div>
                <button onClick={handleSendBroadcast} className="w-full bg-blue-600 text-white py-2 rounded-lg hover:bg-blue-700">{t('whatsapp.send_broadcast')}</button>
            </div>
        </div>
    );
};

const WhatsAppGroups: React.FC = () => {
    const { data, setData, t, showNotification } = useApp();
    const [isModalOpen, setModalOpen] = useState(false);
    const [editingGroup, setEditingGroup] = useState<WhatsAppGroup | null>(null);

    const handleSave = (groupData: Omit<WhatsAppGroup, 'id'>) => {
        setData(prev => {
            if (editingGroup) {
                return { ...prev, whatsAppGroups: prev.whatsAppGroups.map(g => g.id === editingGroup.id ? { ...editingGroup, ...groupData } : g) };
            } else {
                const newGroup: WhatsAppGroup = { id: crypto.randomUUID(), ...groupData };
                return { ...prev, whatsAppGroups: [...prev.whatsAppGroups, newGroup] };
            }
        });
        showNotification(t('common.save'), 'success');
        setModalOpen(false);
    };

    const handleDelete = (id: string) => {
        if(window.confirm(t('common.confirm_delete'))) {
            setData(prev => ({...prev, whatsAppGroups: prev.whatsAppGroups.filter(g => g.id !== id)}));
            showNotification(t('common.delete'), 'success');
        }
    };
    
    return (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
            <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-semibold text-gray-800">{t('whatsapp.groups')}</h3>
                <button onClick={() => {setEditingGroup(null); setModalOpen(true)}} className="bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700">{t('whatsapp.new_group')}</button>
            </div>
            <div className="space-y-3">
                {data.whatsAppGroups.map(group => (
                    <div key={group.id} className="flex justify-between items-center bg-gray-50 p-3 rounded-lg">
                        <div>
                            <p className="font-semibold">{group.name}</p>
                            <p className="text-sm text-gray-600">{group.number}</p>
                        </div>
                        <div>
                            <button onClick={() => {setEditingGroup(group); setModalOpen(true)}} className="text-blue-500 hover:text-blue-700 ltr:mr-3 rtl:ml-3"><i className="fas fa-edit"></i></button>
                            <button onClick={() => handleDelete(group.id)} className="text-red-500 hover:text-red-700"><i className="fas fa-trash"></i></button>
                        </div>
                    </div>
                ))}
            </div>
            <WhatsAppGroupModal isOpen={isModalOpen} onClose={() => setModalOpen(false)} onSave={handleSave} group={editingGroup} />
        </div>
    );
};

const WhatsAppGroupModal: React.FC<{isOpen: boolean; onClose: () => void; onSave: (data: Omit<WhatsAppGroup, 'id'>) => void; group: WhatsAppGroup | null}> = ({isOpen, onClose, onSave, group}) => {
    const {t} = useApp();
    const [name, setName] = useState('');
    const [number, setNumber] = useState('');
    
    useEffect(() => {
        setName(group?.name || '');
        setNumber(group?.number || '');
    }, [group, isOpen]);
    
    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onSave({name, number});
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={group ? t('whatsapp.edit_group') : t('whatsapp.new_group')}>
            <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                    <label className="block text-sm font-medium text-gray-700">{t('whatsapp.group_name')}</label>
                    <input type="text" value={name} onChange={e => setName(e.target.value)} required className="w-full p-2 border border-gray-300 rounded"/>
                </div>
                 <div>
                    <label className="block text-sm font-medium text-gray-700">{t('whatsapp.group_number')}</label>
                    <input type="text" value={number} onChange={e => setNumber(e.target.value)} required className="w-full p-2 border border-gray-300 rounded"/>
                </div>
                <div className="flex justify-end gap-3 pt-4">
                    <button type="button" onClick={onClose} className="bg-gray-200 px-4 py-2 rounded">{t('common.cancel')}</button>
                    <button type="submit" className="bg-blue-600 text-white px-4 py-2 rounded">{t('common.save')}</button>
                </div>
            </form>
        </Modal>
    );
};

const WhatsApp: React.FC = () => {
    const {t} = useApp();
    const [activeTab, setActiveTab] = useState<'messages' | 'broadcast' | 'groups'>('messages');

    return (
        <div>
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 mb-6">
                <div className="flex border-b">
                    <button onClick={() => setActiveTab('messages')} className={`px-6 py-3 font-medium text-sm border-b-2 ${activeTab === 'messages' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500'}`}>{t('whatsapp.messages')}</button>
                    <button onClick={() => setActiveTab('broadcast')} className={`px-6 py-3 font-medium text-sm border-b-2 ${activeTab === 'broadcast' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500'}`}>{t('whatsapp.broadcast')}</button>
                    <button onClick={() => setActiveTab('groups')} className={`px-6 py-3 font-medium text-sm border-b-2 ${activeTab === 'groups' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500'}`}>{t('whatsapp.groups')}</button>
                </div>
            </div>
            <div>
                {activeTab === 'messages' && <WhatsAppMessages />}
                {activeTab === 'broadcast' && <WhatsAppBroadcast />}
                {activeTab === 'groups' && <WhatsAppGroups />}
            </div>
        </div>
    );
};

const Settings: React.FC = () => {
    const { data, setData, t, showNotification } = useApp();
    const { hasPermission } = useAuth();
    
    const [settings, setSettings] = useState(data.settings);

    const handleSave = (e: React.FormEvent) => {
        e.preventDefault();
        setData(prev => ({...prev, settings}));
        showNotification(t('settings.save_success'), 'success');
    };

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const { name, value } = e.target;
        // FIX: Ensure monthlyFee is saved as a number. Input values are strings by default.
        setSettings(prev => ({ ...prev, [name]: name === 'monthlyFee' ? Number(value) : value }));
    };
    
    const handleTabNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = e.target;
        setSettings(prev => ({
            ...prev,
            tabNames: { ...prev.tabNames, [name]: value }
        }));
    };

    return (
        <div className="space-y-6">
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
                <h3 className="text-lg font-semibold text-gray-800 mb-4">{t('settings.association')}</h3>
                <form onSubmit={handleSave} className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium">{t('settings.association_name')}</label>
                        <input type="text" name="associationName" value={settings.associationName} onChange={handleInputChange} className="w-full p-2 border border-gray-300 rounded"/>
                    </div>
                     <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium">{t('settings.monthly_fee')}</label>
                            <input type="number" name="monthlyFee" value={settings.monthlyFee} onChange={handleInputChange} className="w-full p-2 border border-gray-300 rounded"/>
                        </div>
                        <div>
                            <label className="block text-sm font-medium">{t('settings.currency')}</label>
                            <select name="currency" value={settings.currency} onChange={handleInputChange} className="w-full p-2 border border-gray-300 rounded">
                                <option value="MRU">Ouguiya (MRU)</option>
                                <option value="€">Euro (€)</option>
                                <option value="$">Dollar ($)</option>
                                <option value="£">Pound (£)</option>
                            </select>
                        </div>
                     </div>
                    {hasPermission('edit_settings') && <button type="submit" className="bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700">{t('common.save')}</button>}
                </form>
            </div>
            
            {hasPermission('customize_ui') && (
                 <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
                    <h3 className="text-lg font-semibold text-gray-800 mb-4">{t('settings.ui_customization')}</h3>
                    <form onSubmit={handleSave} className="space-y-4">
                         <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                            {Object.keys(settings.tabNames).map(key => (
                                <div key={key}>
                                    <label className="block text-sm font-medium capitalize">{key}</label>
                                    <input type="text" name={key} value={settings.tabNames[key as keyof typeof settings.tabNames]} onChange={handleTabNameChange} className="w-full p-2 border border-gray-300 rounded"/>
                                </div>
                            ))}
                        </div>
                        <button type="submit" className="bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700">{t('common.save')}</button>
                    </form>
                </div>
            )}

            {hasPermission('manage_system_users') && <SystemUserManagement />}
        </div>
    );
};

const SystemUserManagement: React.FC = () => {
    const { data, setData, t, showNotification } = useApp();
    const { currentUser } = useAuth();
    const [isModalOpen, setModalOpen] = useState(false);
    const [editingUser, setEditingUser] = useState<SystemUser | null>(null);
    const [isUnlocked, setUnlocked] = useState(false);
    const [password, setPassword] = useState('');

    const handleUnlock = (e: React.FormEvent) => {
        e.preventDefault();
        if (password === currentUser?.password) {
            setUnlocked(true);
            setPassword('');
        } else {
            showNotification(t('settings.wrong_password'), 'error');
        }
    };
    
    const handleSaveUser = (userData: Omit<SystemUser, 'id' | 'permissions'> & {password?: string}) => {
        // FIX: Use editingUser.id instead of userData.id, as userData does not have an id property.
        if(editingUser && editingUser.id === currentUser?.id && userData.role !== currentUser.role){
            showNotification(t('settings.cannot_change_own_role'), 'error');
            return;
        }

        setData(prev => {
            const roles = DataService.getRoles();
            if (editingUser) { // Update
                return {
                    ...prev,
                    systemUsers: prev.systemUsers.map(u => u.id === editingUser.id ? { ...u, ...userData, password: userData.password || u.password, permissions: roles[userData.role] } : u)
                };
            } else { // Create
                const newUser: SystemUser = { id: crypto.randomUUID(), ...userData, password: userData.password!, permissions: roles[userData.role] };
                return { ...prev, systemUsers: [...prev.systemUsers, newUser] };
            }
        });
        showNotification(t('common.save'), 'success');
        setModalOpen(false);
    };

    const handleDeleteUser = (id: string) => {
        if (id === currentUser?.id) {
            showNotification(t('settings.cannot_delete_self'), 'error');
            return;
        }
        if(window.confirm(t('common.confirm_delete'))) {
            setData(prev => ({ ...prev, systemUsers: prev.systemUsers.filter(u => u.id !== id) }));
            showNotification(t('common.delete'), 'success');
        }
    };
    
    if (!isUnlocked) {
        return (
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
                <h3 className="text-lg font-semibold text-gray-800 mb-4">{t('settings.unlock_management')}</h3>
                <p className="text-sm text-gray-600 mb-4">{t('settings.enter_password_prompt')}</p>
                <form onSubmit={handleUnlock} className="flex gap-2">
                    <input type="password" value={password} onChange={e => setPassword(e.target.value)} required className="flex-grow p-2 border border-gray-300 rounded-lg"/>
                    <button type="submit" className="bg-blue-600 text-white px-4 py-2 rounded-lg">{t('settings.unlock')}</button>
                </form>
            </div>
        );
    }
    
    return (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
            <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-semibold text-gray-800">{t('settings.system_users')}</h3>
                <button onClick={() => {setEditingUser(null); setModalOpen(true)}} className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700">{t('settings.new_user')}</button>
            </div>
            <div className="space-y-3">
                {data.systemUsers.map(user => (
                    <div key={user.id} className="flex justify-between items-center bg-gray-50 p-3 rounded-lg">
                        <div>
                            <p className="font-semibold">{user.username}</p>
                            <p className="text-sm text-gray-600 capitalize">{user.role}</p>
                        </div>
                         <div>
                            <button onClick={() => {setEditingUser(user); setModalOpen(true)}} className="text-blue-500 hover:text-blue-700 ltr:mr-3 rtl:ml-3"><i className="fas fa-edit"></i></button>
                            <button onClick={() => handleDeleteUser(user.id)} className="text-red-500 hover:text-red-700"><i className="fas fa-trash"></i></button>
                        </div>
                    </div>
                ))}
            </div>
            <SystemUserModal isOpen={isModalOpen} onClose={() => setModalOpen(false)} onSave={handleSaveUser} user={editingUser}/>
        </div>
    );
};

const SystemUserModal: React.FC<{isOpen: boolean; onClose: () => void; onSave: (data: Omit<SystemUser, 'id' | 'permissions'> & {password?: string}) => void; user: SystemUser | null}> = ({isOpen, onClose, onSave, user}) => {
    const {t} = useApp();
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [role, setRole] = useState<UserRole>('user');

    useEffect(() => {
        setUsername(user?.username || '');
        setRole(user?.role || 'user');
        setPassword('');
    }, [user, isOpen]);
    
    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if(!user && !password){
            alert(t('common.required_field'));
            return;
        }
        onSave({username, role, password: password || undefined});
    };

    return(
        <Modal isOpen={isOpen} onClose={onClose} title={user ? t('settings.edit_user') : t('settings.new_user')}>
             <form onSubmit={handleSubmit} className="space-y-4">
                 <div>
                    <label className="block text-sm font-medium">{t('settings.username')}</label>
                    <input type="text" value={username} onChange={e => setUsername(e.target.value)} required className="w-full p-2 border border-gray-300 rounded"/>
                 </div>
                 <div>
                    <label className="block text-sm font-medium">{t('settings.password')}</label>
                    <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder={user ? t('settings.password') : ''} required={!user} className="w-full p-2 border border-gray-300 rounded"/>
                 </div>
                  <div>
                    <label className="block text-sm font-medium">{t('common.role')}</label>
                    <select value={role} onChange={e => setRole(e.target.value as UserRole)} className="w-full p-2 border border-gray-300 rounded">
                        <option value="user">User</option>
                        <option value="admin">Admin</option>
                        <option value="superadmin">Super Admin</option>
                    </select>
                  </div>
                 <div className="flex justify-end gap-3 pt-4">
                    <button type="button" onClick={onClose} className="bg-gray-200 px-4 py-2 rounded">{t('common.cancel')}</button>
                    <button type="submit" className="bg-blue-600 text-white px-4 py-2 rounded">{t('common.save')}</button>
                </div>
            </form>
        </Modal>
    )
}


// --- MAIN LAYOUT ---
const AppContainer: React.FC = () => {
    const { activeSection, t, lang, setLang, data } = useApp();
    const { logout } = useAuth();
    const [isSidebarOpen, setSidebarOpen] = useState(false);

    const toggleLanguage = () => {
        const newLang = lang === 'fr' ? 'ar' : 'fr';
        setLang(newLang);
        document.documentElement.lang = newLang;
        document.documentElement.dir = newLang === 'ar' ? 'rtl' : 'ltr';
    };
    
    const handlePdfExport = async () => {
        const { jsPDF } = (window as any).jspdf;
        const doc = new jsPDF();
        
        doc.setFont('helvetica', 'bold');
        doc.text(data.settings.associationName, 14, 20);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10);
        doc.text(`${t('common.date')}: ${new Date().toLocaleDateString()}`, 14, 26);
        
        // Add sections... (this is a simplified example)
        doc.setFontSize(14);
        doc.text(t('nav.dashboard'), 14, 40);
        (doc as any).autoTable({
            startY: 45,
            head: [[t('dashboard.totalMembers'), t('dashboard.payingMembers'), t('dashboard.lateMembers'), t('dashboard.treasury')]],
            body: [[
                data.members.length,
                new Set(data.payments.filter(p => p.year === new Date().getFullYear() && p.month === new Date().getMonth()+1).map(p => p.userId)).size,
                DataService.getLatePayersData(data.members, data.payments, data.settings, new Date().getFullYear(), new Date().getMonth()+1).length,
                `${data.transactions.reduce((acc, t) => acc + (t.type === 'entrée' ? t.amount : -t.amount), 0)} ${data.settings.currency}`
            ]],
        });

        doc.save(`report_${new Date().toISOString().split('T')[0]}.pdf`);
    };

    const sectionTitle = data.settings.tabNames[activeSection];
    
    return (
        <div className="bg-gray-50">
            <Sidebar onLogout={logout} onToggleLanguage={toggleLanguage} isSidebarOpen={isSidebarOpen} setSidebarOpen={setSidebarOpen}/>
            
            <div className="lg:ltr:ml-64 lg:rtl:mr-64 transition-all duration-300">
                <Header title={sectionTitle} onToggleSidebar={() => setSidebarOpen(true)} onPdfExport={handlePdfExport} />
                <main className="p-6">
                    {activeSection === 'dashboard' && <Dashboard />}
                    {activeSection === 'cotisations' && <Cotisations />}
                    {activeSection === 'users' && <Users />}
                    {activeSection === 'treasury' && <Treasury />}
                    {activeSection === 'whatsapp' && <WhatsApp />}
                    {activeSection === 'settings' && <Settings />}
                </main>
            </div>
            
            {/* Overlay for mobile */}
            {isSidebarOpen && <div className="fixed inset-0 bg-black bg-opacity-50 z-30 lg:hidden" onClick={() => setSidebarOpen(false)}></div>}
        </div>
    );
};

const Sidebar: React.FC<{onLogout: () => void; onToggleLanguage: () => void; isSidebarOpen: boolean; setSidebarOpen: (isOpen: boolean) => void}> = ({onLogout, onToggleLanguage, isSidebarOpen, setSidebarOpen}) => {
    const { activeSection, setActiveSection, t, lang, data } = useApp();
    const { hasPermission } = useAuth();
    
    const navItems = [
        { id: 'dashboard', icon: 'fa-chart-pie', permission: 'view_dashboard' },
        { id: 'cotisations', icon: 'fa-euro-sign', permission: 'view_cotisations' },
        { id: 'users', icon: 'fa-users', permission: 'view_users' },
        { id: 'treasury', icon: 'fa-wallet', permission: 'view_treasury' },
        { id: 'whatsapp', icon: 'fab fa-whatsapp', permission: 'use_whatsapp' },
        { id: 'settings', icon: 'fa-cog', permission: 'view_settings' },
    ] as const;

    return (
         <div className={`fixed top-0 ltr:left-0 rtl:right-0 w-64 h-full bg-white shadow-lg transform ${isSidebarOpen ? 'translate-x-0' : 'ltr:-translate-x-full rtl:translate-x-full'} lg:translate-x-0 transition-transform duration-300 z-40`}>
            <div className="p-6">
                <h1 className="text-xl font-bold text-gray-800 mb-8">{data.settings.associationName}</h1>
                <nav className="space-y-2">
                    {navItems.map(item => hasPermission(item.permission) && (
                        <a key={item.id} href={`#${item.id}`} onClick={() => { setActiveSection(item.id); setSidebarOpen(false); }}
                           className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${activeSection === item.id ? 'bg-blue-50 text-blue-600' : 'text-gray-700 hover:bg-gray-100'}`}>
                            <i className={`fas ${item.icon} w-5`}></i>
                            <span>{data.settings.tabNames[item.id]}</span>
                        </a>
                    ))}
                    <a href="#" onClick={onToggleLanguage} className="flex items-center gap-3 px-4 py-3 rounded-lg text-gray-700 hover:bg-gray-100">
                        <i className="fas fa-language w-5"></i>
                        <span>{lang === 'fr' ? 'العربية' : 'Français'}</span>
                    </a>
                    <a href="#" onClick={onLogout} className="flex items-center gap-3 px-4 py-3 rounded-lg text-red-600 hover:bg-red-50">
                        <i className="fas fa-sign-out-alt w-5"></i>
                        <span>{t('nav.logout')}</span>
                    </a>
                </nav>
            </div>
        </div>
    );
};

const Header: React.FC<{title: string; onToggleSidebar: () => void; onPdfExport: () => void}> = ({ title, onToggleSidebar, onPdfExport }) => {
    const {t} = useApp();
    const [time, setTime] = useState(new Date().toLocaleTimeString());
    
    useEffect(() => {
        const timer = setInterval(() => setTime(new Date().toLocaleTimeString()), 1000);
        return () => clearInterval(timer);
    }, []);

    return (
        <header className="bg-white shadow-sm border-b p-4">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                    <button onClick={onToggleSidebar} className="lg:hidden text-gray-600">
                        <i className="fas fa-bars"></i>
                    </button>
                    <h2 className="text-2xl font-semibold text-gray-800">{title}</h2>
                </div>
                 <div className="flex items-center gap-4">
                     <button onClick={onPdfExport} className="hidden sm:block bg-red-500 text-white px-3 py-1.5 rounded-lg text-sm hover:bg-red-600">
                        <i className="fas fa-file-pdf ltr:mr-2 rtl:ml-2"></i>
                        {t('common.export_pdf')}
                    </button>
                    <div className="text-sm text-gray-500">
                        <i className="far fa-clock ltr:mr-1 rtl:ml-1"></i>
                        <span>{time}</span>
                    </div>
                 </div>
            </div>
        </header>
    );
};


const Login: React.FC<{ onLogin: (user: string, pass: string) => boolean }> = ({ onLogin }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const success = onLogin(username, password);
    if (!success) {
      setError("Nom d'utilisateur ou mot de passe incorrect.");
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100">
        <div className="bg-white rounded-2xl shadow-xl p-8 w-full max-w-md mx-4">
            <h1 className="text-3xl font-bold text-gray-800 text-center mb-6">Gestion Cotisations</h1>
            <form onSubmit={handleSubmit} className="space-y-6">
                {error && <p className="text-red-500 text-sm text-center">{error}</p>}
                <div>
                    <label className="block text-sm font-medium text-gray-700">Nom d'utilisateur</label>
                    <input type="text" value={username} onChange={e => setUsername(e.target.value)} required className="w-full px-4 py-3 border border-gray-300 rounded-lg" />
                </div>
                 <div>
                    <label className="block text-sm font-medium text-gray-700">Mot de passe</label>
                    <input type="password" value={password} onChange={e => setPassword(e.target.value)} required className="w-full px-4 py-3 border border-gray-300 rounded-lg" />
                </div>
                <button type="submit" className="w-full bg-blue-600 text-white py-3 rounded-lg font-medium hover:bg-blue-700">Se connecter</button>
            </form>
        </div>
    </div>
  );
};

const Notification: React.FC<{ message: string; type: 'success' | 'error' | 'info'; onDismiss: () => void }> = ({ message, type, onDismiss }) => {
    useEffect(() => {
        const timer = setTimeout(onDismiss, 3000);
        return () => clearTimeout(timer);
    }, [onDismiss]);

    const colors = {
        success: 'bg-green-500',
        error: 'bg-red-500',
        info: 'bg-blue-500',
    };

    return (
        <div className={`fixed bottom-5 ltr:right-5 rtl:left-5 text-white px-6 py-3 rounded-lg shadow-lg z-50 ${colors[type]}`}>
            {message}
        </div>
    );
};

// --- PROVIDERS ---
const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { data } = useApp();
    const [currentUser, setCurrentUser] = useState<SystemUser | null>(() => {
        const stored = sessionStorage.getItem('currentUser');
        return stored ? JSON.parse(stored) : null;
    });

    useEffect(() => {
        if (currentUser) {
            sessionStorage.setItem('currentUser', JSON.stringify(currentUser));
        } else {
            sessionStorage.removeItem('currentUser');
        }
    }, [currentUser]);

    const login = (username: string, password: string): boolean => {
        const user = data.systemUsers.find(u => u.username === username && u.password === password);
        if (user) {
            setCurrentUser(user);
            return true;
        }
        return false;
    };

    const logout = () => {
        setCurrentUser(null);
    };
    
    const hasPermission = (permission: Permission) => {
        return currentUser?.permissions.includes(permission) || false;
    }

    return (
        <AuthContext.Provider value={{ currentUser, login, logout, hasPermission }}>
            {children}
        </AuthContext.Provider>
    );
};


const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [data, setData] = useState<AppData>(() => DataService.loadData());
  const [stats, setStats] = useState<DashboardStats>(() => DataService.calculateDashboardStats(data.members, data.payments, data.transactions, data.settings, translations.fr));
  const [activeSection, setActiveSection] = useState<ActiveSection>('dashboard');
  const [lang, setLang] = useState<Language>('fr');
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);

  useEffect(() => {
    DataService.saveData(data);
    setStats(DataService.calculateDashboardStats(data.members, data.payments, data.transactions, data.settings, translations[lang]));
  }, [data, lang]);

  const t = (key: string, options?: { [key: string]: string | number }) => {
      const keys = key.split('.');
      let text: any = keys.reduce((obj, k) => (obj && obj[k] != null) ? obj[k] : key, translations[lang] as any);

      // FIX: If a partial translation key is used (e.g., 'dashboard'), the reduce function
      // can return an object instead of a string, causing errors. Fallback to the key itself.
      if (typeof text !== 'string') {
          text = key;
      }

      if (options) {
        text = Object.entries(options).reduce((str, [k, v]) => str.replace(`{${k}}`, String(v)), text);
      }
      return text;
  };
  
  const showNotification = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
      setNotification({ message, type });
  };

  return (
    <AppContext.Provider value={{ data, setData, stats, activeSection, setActiveSection, lang, setLang, t, showNotification }}>
        <AuthProvider>
            {children}
            {notification && <Notification message={notification.message} type={notification.type} onDismiss={() => setNotification(null)} />}
        </AuthProvider>
    </AppContext.Provider>
  );
};


const App: React.FC = () => {
  const { currentUser, login } = useAuth();
  
  if (!currentUser) {
    return <Login onLogin={login} />;
  }

  return <AppContainer />;
};

// The final export that wraps everything
const Providers: React.FC = () => {
    return (
        <AppProvider>
            <App />
        </AppProvider>
    );
};

export default Providers;
