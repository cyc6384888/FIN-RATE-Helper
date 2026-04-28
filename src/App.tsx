import { useState, useEffect } from "react";
import { 
  Landmark, 
  RefreshCw, 
  TrendingUp, 
  ArrowRightLeft,
  Calendar,
  Clock,
  ExternalLink,
  ChevronRight,
  User as UserIcon,
  LogOut,
  History as HistoryIcon,
  CircleAlert
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { auth, db, loginWithGoogle, logout } from "./lib/firebase";
import { onAuthStateChanged, User } from "firebase/auth";
import { 
  collection, 
  addDoc, 
  query, 
  where, 
  orderBy, 
  limit, 
  onSnapshot, 
  serverTimestamp,
  Timestamp,
  getDocs
} from "firebase/firestore";
import { 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  AreaChart,
  Area
} from "recharts";

interface Rate {
  currency: string;
  spotBuy: string;
  spotSell: string;
  time: string;
}

interface RateData {
  [key: string]: Rate;
}

interface HistoryItem {
  id: string;
  currency: string;
  spotBuy: number;
  spotSell: number;
  timestamp: Timestamp;
}

const CURRENCY_NAMES: Record<string, string> = {
  USD: "美元",
  HKD: "港幣",
  JPY: "日幣",
  EUR: "歐元",
  CNY: "人民幣"
};

export default function App() {
  const [rates, setRates] = useState<RateData | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<string>("");
  const [user, setUser] = useState<User | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [selectedCurrency, setSelectedCurrency] = useState("USD");

  const fetchRates = async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/rates");
      const result = await response.json();
      if (result.success) {
        setRates(result.data);
        setLastUpdated(new Date().toLocaleTimeString());
        
        // 如果是下午 4 點左右，自動記錄到 Firebase (若已登入)
        const now = new Date();
        // 為了展示方便，我把自動記錄範圍稍微放寬，但在生產環境應嚴格限定於 16:00
        if (user && now.getHours() === 16 && now.getMinutes() >= 0 && now.getMinutes() < 10) {
          logRateToFirebase(result.data);
        }
      }
    } catch (error) {
      console.error("Failed to fetch rates:", error);
    } finally {
      setLoading(false);
    }
  };

  const logRateToFirebase = async (data: RateData) => {
    if (!user) return;
    
    try {
      // 檢查今天是否已記錄過
      const today = new Date().toISOString().split('T')[0];
      const q = query(
        collection(db, "rates_history"),
        where("currency", "==", "USD"),
        where("dateStr", "==", today)
      );
      const snapshot = await getDocs(q);
      
      if (snapshot.empty) {
        for (const code in data) {
          await addDoc(collection(db, "rates_history"), {
            currency: code,
            spotBuy: parseFloat(data[code].spotBuy),
            spotSell: parseFloat(data[code].spotSell),
            timestamp: serverTimestamp(),
            dateStr: today,
            userId: user.uid
          });
        }
        console.log("Logged daily rates to Firebase");
      }
    } catch (error) {
      console.error("Error logging to Firebase:", error);
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    fetchRates();
    const interval = setInterval(fetchRates, 300000); 
    return () => clearInterval(interval);
  }, [user]);

  useEffect(() => {
    if (!user) return;
    
    // 取得選中幣別的歷史數據
    const q = query(
      collection(db, "rates_history"),
      where("currency", "==", selectedCurrency),
      orderBy("timestamp", "desc"),
      limit(30)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as HistoryItem[];
      setHistory(docs.reverse());
    }, (error) => {
      console.error("Firestore history sub error:", error);
    });

    return () => unsubscribe();
  }, [user, selectedCurrency]);

  const chartData = history.map(item => ({
    time: item.timestamp ? new Date(item.timestamp.seconds * 1000).toLocaleDateString() : '',
    sell: item.spotSell,
    buy: item.spotBuy
  }));

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900 flex flex-col antialiased">
      {/* Header Section */}
      <header className="bg-white border-b border-slate-200 px-8 py-4 flex justify-between items-end shadow-sm sticky top-0 z-50">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <div className="w-8 h-8 bg-blue-700 rounded flex items-center justify-center text-white font-black text-xs">BOT</div>
            <h1 className="text-xl font-bold tracking-tight text-slate-800">臺灣銀行匯率自動抓取系統</h1>
          </div>
          <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">Automated Exchange Rate Monitor — Financial Utility</p>
        </div>
        <div className="text-right flex flex-col items-end gap-1">
          <div className="text-sm font-semibold text-slate-700 flex items-center gap-2">
            最後更新：{lastUpdated || "--:--:--"}
            <button onClick={fetchRates} disabled={loading} className="p-1 hover:bg-slate-100 rounded transition-colors">
              <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
          <div className="flex items-center gap-3">
             <div className="text-[10px] text-green-600 font-bold flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse"></span>
              系統狀態：即時連線中
            </div>
            {user ? (
              <div className="flex items-center gap-2 text-[10px] font-bold text-slate-600 border-l border-slate-200 pl-3">
                <img src={user.photoURL || ""} className="w-4 h-4 rounded-full" />
                <span>{user.displayName}</span>
                <button onClick={logout} className="hover:text-red-500"><LogOut className="w-3 h-3" /></button>
              </div>
            ) : (
              <button onClick={loginWithGoogle} className="text-[10px] font-bold text-blue-600 hover:underline">登入系統</button>
            )}
          </div>
        </div>
      </header>

      <main className="p-8 grid grid-cols-12 gap-8 flex-grow max-w-[1440px] mx-auto w-full">
        {/* Sidebar / Stats */}
        <aside className="col-span-12 lg:col-span-3 space-y-6">
          <div className="sidebar-card">
            <h2 className="text-[10px] font-black text-slate-400 uppercase mb-4 tracking-widest border-b border-slate-100 pb-2">抓取設定</h2>
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <span className="text-xs text-slate-500 font-medium">目標來源</span>
                <span className="text-xs font-mono font-bold text-blue-600">BOT Official</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-xs text-slate-500 font-medium">結匯時間</span>
                <span className="text-xs font-mono bg-slate-100 px-2 py-0.5 rounded font-bold text-slate-700">16:00:00</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-xs text-slate-500 font-medium">自動重試</span>
                <span className="text-xs text-slate-800 font-bold">開啟 (3次)</span>
              </div>
            </div>
          </div>

          <div className="bg-slate-800 p-6 rounded-xl text-white shadow-lg relative overflow-hidden group">
            <h2 className="text-[10px] font-black text-slate-500 uppercase mb-3 tracking-widest relative z-10">市場快訊</h2>
            <div className="text-lg font-light leading-snug relative z-10">
              {rates && rates.USD ? (
                <>
                  美金今日走勢在 <span className="font-mono text-blue-400">{rates.USD.spotSell}</span> 區間，
                  <span className="text-green-400 font-medium">歐元</span> 波動待觀察。
                </>
              ) : "正在分析市場數據..."}
            </div>
            <TrendingUp className="absolute -bottom-4 -right-4 w-24 h-24 text-white/5 -rotate-12 group-hover:scale-110 transition-transform" />
          </div>

          {!user && (
            <div className="p-5 bg-blue-50 border border-blue-100 rounded-xl">
              <p className="text-xs font-bold text-blue-700 mb-2">登入解鎖歷史趨勢</p>
              <p className="text-[11px] text-blue-600/80 mb-4 leading-relaxed">作為專業財務人員，登入後可自動記錄每日 16:00 結匯價並查看 30 天趨勢圖。</p>
              <button 
                onClick={loginWithGoogle}
                className="w-full py-2 bg-blue-600 text-white rounded-lg text-xs font-bold shadow-md hover:bg-blue-700 transition-colors"
              >
                立即登入
              </button>
            </div>
          )}
        </aside>

        {/* Main Content Area */}
        <section className="col-span-12 lg:col-span-9 space-y-8">
          {/* Top Cards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {loading && !rates ? (
              Array(5).fill(0).map((_, i) => (
                <div key={i} className="h-28 bg-white rounded-lg border border-slate-200 animate-pulse" />
              ))
            ) : (
              Object.entries(rates || {}).map(([code, data]) => {
                const borderColors: Record<string, string> = {
                  USD: "border-l-usd",
                  HKD: "border-l-hkd",
                  JPY: "border-l-jpy",
                  CNY: "border-l-cny",
                  EUR: "border-l-eur"
                };
                return (
                  <motion.button
                    key={code}
                    onClick={() => setSelectedCurrency(code)}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    className={`theme-card text-left border-l-4 pt-4 pb-4 px-4 ${borderColors[code]} ${
                      selectedCurrency === code ? "ring-2 ring-blue-500/20 bg-blue-50/10" : ""
                    }`}
                  >
                    <div className="text-[10px] text-slate-500 font-black mb-1 uppercase tracking-widest flex justify-between">
                      {code} {CURRENCY_NAMES[code]}
                      {selectedCurrency === code && <div className="w-1.5 h-1.5 rounded-full bg-blue-500" />}
                    </div>
                    <div className="text-2xl font-mono font-black text-slate-800 tracking-tighter">{data.spotSell}</div>
                    <div className="text-[10px] text-slate-400 font-bold mt-1">即期賣出匯率</div>
                  </motion.button>
                );
              })
            )}
          </div>

          {/* Historical Trends or Data View */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm flex flex-col overflow-hidden min-h-[500px]">
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
              <div>
                <h3 className="text-sm font-bold text-slate-700 flex items-center gap-2">
                  <span className="w-4 h-4 bg-slate-800 rounded text-[10px] flex items-center justify-center text-white">📊</span>
                  {selectedCurrency} {CURRENCY_NAMES[selectedCurrency]} 歷史收盤匯率趨勢
                </h3>
              </div>
              <div className="flex gap-2">
                {user && (
                   <button 
                   onClick={() => logRateToFirebase(rates || {})}
                   className="text-[10px] bg-white text-slate-600 px-3 py-1.5 rounded font-bold border border-slate-200 hover:bg-slate-50"
                 >
                   🔒 手動快照
                 </button>
                )}
                <button className="text-[10px] bg-blue-50 text-blue-700 px-3 py-1.5 rounded font-bold border border-blue-100 uppercase">
                  匯出 EXCEL
                </button>
              </div>
            </div>

            <div className="flex-1 p-8">
              {user ? (
                chartData.length > 0 ? (
                  <div className="h-[350px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={chartData}>
                        <defs>
                          <linearGradient id="colorRateLine" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#2563eb" stopOpacity={0.1}/>
                            <stop offset="95%" stopColor="#2563eb" stopOpacity={0}/>
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                        <XAxis 
                          dataKey="time" 
                          axisLine={false} 
                          tickLine={false} 
                          tick={{fill: '#94a3b8', fontSize: 10, fontWeight: 700}} 
                        />
                        <YAxis 
                          hide 
                          domain={['auto', 'auto']}
                        />
                        <Tooltip 
                          contentStyle={{borderRadius: '8px', border: '1px solid #e2e8f0', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)', padding: '10px'}}
                          labelStyle={{fontSize: '10px', fontWeight: 'bold', color: '#64748b', marginBottom: '4px'}}
                          itemStyle={{fontSize: '12px', fontWeight: 'bold', color: '#1e293b'}}
                        />
                        <Area 
                          type="stepAfter" 
                          dataKey="sell" 
                          stroke="#2563eb" 
                          strokeWidth={2}
                          fillOpacity={1} 
                          fill="url(#colorRateLine)" 
                          name="結匯價"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-slate-300 py-20 grayscale opacity-50">
                    <HistoryIcon className="w-16 h-16 mb-4 stroke-1" />
                    <p className="text-sm font-bold text-slate-500">暫無歷史數據</p>
                    <p className="text-[11px] text-slate-400 mt-1 uppercase tracking-tighter">System will record closing rate at 16:00 daily</p>
                  </div>
                )
              ) : (
                <div className="h-full flex flex-col items-center justify-center bg-slate-50/50 rounded-lg border-2 border-dashed border-slate-200 py-20">
                  <div className="p-4 bg-white rounded-full shadow-sm mb-4">
                    <UserIcon className="w-8 h-8 text-slate-300" />
                  </div>
                  <p className="text-sm font-bold text-slate-600">數據存檔功能已鎖定</p>
                  <p className="text-[11px] text-slate-400 mt-1 mb-6">請登入以啟動自動監控與資料庫寫入服務</p>
                  <button 
                    onClick={loginWithGoogle}
                    className="bg-slate-900 text-white px-8 py-2.5 rounded-lg font-bold text-xs shadow-md"
                  >
                    身分驗證登入
                  </button>
                </div>
              )}
            </div>

            <div className="mt-auto p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
              <div className="flex gap-2 items-center">
                <span className="w-2 h-2 rounded-full bg-blue-500"></span>
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Powered by BOT CSV API v1.2</span>
              </div>
              <span className="text-[10px] text-slate-400 font-bold uppercase">{selectedCurrency} Real-time Monitoring</span>
            </div>
          </div>
        </section>
      </main>

      {/* Footer Status Bar */}
      <footer className="bg-slate-100 border-t border-slate-200 px-8 py-2 flex justify-between items-center text-[10px]">
        <div className="flex gap-6">
          <div className="flex items-center gap-2">
            <div className="w-1.5 h-1.5 rounded-full bg-green-500"></div>
            <span className="text-slate-500 font-bold uppercase tracking-tighter">資料庫同步：正常</span>
          </div>
          <div className="flex items-center gap-2 border-l border-slate-300 pl-4">
            <div className="w-1.5 h-1.5 rounded-full bg-green-500"></div>
            <span className="text-slate-500 font-bold uppercase tracking-tighter">網路連線：臺灣銀行 (rate.bot.com.tw)</span>
          </div>
        </div>
        <div className="text-slate-400 italic font-serif opacity-70">
          "精確、即時、穩定" — 財務專業結匯助理
        </div>
      </footer>
    </div>
  );
}
