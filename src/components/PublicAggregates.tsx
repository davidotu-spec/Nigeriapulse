import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  BookOpen, 
  ShieldCheck, 
  Scale, 
  TrendingUp, 
  Map, 
  Activity, 
  FileSpreadsheet, 
  Layers, 
  Info, 
  ChevronRight, 
  FileText,
  UserCheck,
  Percent,
  CheckCircle2,
  ListFilter
} from 'lucide-react';
import { useSurvey } from '../context/SurveyContext';
import { ResearchService, PublicSurveyAggregate } from '../services/researchService';
import { cn } from '../lib/utils';

export function PublicAggregates() {
  const { currentSurvey } = useSurvey();
  const [loading, setLoading] = useState(true);
  const [aggregates, setAggregates] = useState<PublicSurveyAggregate | null>(null);
  const [allAggregatesList, setAllAggregatesList] = useState<Array<{ id: string; question: string; totalVotes: number; weekLabel: string; representativeness: string }>>([]);
  const [selectedId, setSelectedId] = useState<string>('default');
  const [activeTab, setActiveTab] = useState<'summary' | 'demographics' | 'regions' | 'methodology'>('summary');

  // Load available report structures and initial active aggregate
  useEffect(() => {
    async function loadInitialData() {
      setLoading(true);
      try {
        const list = await ResearchService.listAllPublicAggregates();
        setAllAggregatesList(list);

        // If a survey is currently active on the main app, fetch its aggregates
        const targetId = currentSurvey?.id || 'economic_pulse';
        setSelectedId(targetId);
        
        const data = await ResearchService.fetchSurveyAggregate(targetId);
        setAggregates(data);
      } catch (err) {
        console.error("Error loading aggregates:", err);
      } finally {
        setLoading(false);
      }
    }
    loadInitialData();
  }, [currentSurvey]);

  // Handle report selection change
  const handleSelectReport = async (id: string) => {
    setLoading(true);
    setSelectedId(id);
    try {
      const data = await ResearchService.fetchSurveyAggregate(id);
      setAggregates(data);
    } catch (err) {
      console.error("Error loading aggregates:", err);
    } finally {
      setLoading(false);
    }
  };

  if (loading && !aggregates) {
    return (
      <div className="bg-white rounded-[40px] border border-slate-100 p-12 shadow-sm flex flex-col items-center justify-center min-h-[400px]">
        <div className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mb-4" />
        <p className="text-xs font-black uppercase tracking-widest text-slate-400">Assembling research aggregates...</p>
      </div>
    );
  }

  if (!aggregates) return null;

  return (
    <div id="public-research-portal" className="bg-white rounded-[40px] border border-slate-200/80 p-6 md:p-10 shadow-sm relative overflow-hidden">
      {/* Decorative background grid and color highlights */}
      <div className="absolute top-0 right-0 w-80 h-80 bg-emerald-50/40 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
      <div className="absolute bottom-0 left-0 w-80 h-80 bg-blue-50/30 rounded-full blur-3xl pointer-events-none -ml-20 -mb-20" />

      {/* Portal Header */}
      <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6 border-b border-slate-100 pb-8 mb-8">
        <div>
          <div className="inline-flex items-center gap-2 bg-blue-50 border border-blue-100 px-3 py-1 rounded-full text-nigeria-blue text-[10px] font-black tracking-widest uppercase mb-3">
            <Layers size={11} className="animate-pulse" />
            Research & Verification Aggregates
          </div>
          <h2 className="text-2xl md:text-3xl font-black tracking-tight text-slate-800">
            Public Voice Research Portal
          </h2>
          <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mt-1">
            Weighted aggregates and statistical validity indicators for researchers and policymakers
          </p>
        </div>

        {/* Aggregate Selector Dropdown */}
        <div className="flex items-center gap-3 self-start lg:self-center bg-slate-50 border border-slate-200/60 p-2 rounded-2xl">
          <ListFilter size={16} className="text-slate-400 ml-2" />
          <select 
            id="research-report-select"
            value={selectedId}
            onChange={(e) => handleSelectReport(e.target.value)}
            className="bg-transparent text-xs font-black uppercase tracking-wider text-slate-700 focus:outline-none cursor-pointer pr-4"
          >
            <option value="default" className="text-xs">General Aggregates Report</option>
            {allAggregatesList.map(item => (
              <option key={item.id} value={item.id} className="text-xs">
                {item.weekLabel}: {item.question.substring(0, 30)}...
              </option>
            ))}
            {currentSurvey && currentSurvey.id !== 'economic_pulse' && currentSurvey.id !== 'default' && (
              <option value={currentSurvey.id} className="text-xs">
                {currentSurvey.weekLabel || 'Live Pulse'}: {currentSurvey.question.substring(0, 30)}...
              </option>
            )}
          </select>
        </div>
      </div>

      {/* Loading overlay for smooth tab/option transition */}
      <div className="relative z-10">
        {loading ? (
          <div className="absolute inset-0 bg-white/60 backdrop-blur-3xs flex items-center justify-center z-50">
            <div className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : null}

        {/* Current Aggregate Metadata Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          {/* Weighted Index */}
          <div className="bg-slate-50 border border-slate-100 p-6 rounded-3xl flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Weighted Index</span>
              <div className="w-7 h-7 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center text-xs font-bold">
                <TrendingUp size={14} />
              </div>
            </div>
            <div>
              <p className="text-2xl font-black text-slate-800">{aggregates.weightedIndex}/100</p>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-tight mt-1">Overall Civic Alignment</p>
            </div>
          </div>

          {/* Sample Representativeness */}
          <div className="bg-slate-50 border border-slate-100 p-6 rounded-3xl flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Representativeness</span>
              <div className="w-7 h-7 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center text-xs font-bold">
                <UserCheck size={14} />
              </div>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <p className="text-2xl font-black text-slate-800">{aggregates.sampleRepresentativeness}</p>
                <span className={cn(
                  "text-[8px] font-black uppercase px-2 py-0.5 rounded-full",
                  aggregates.sampleRepresentativeness === 'High' ? "bg-emerald-100 text-emerald-700" :
                  aggregates.sampleRepresentativeness === 'Medium' ? "bg-blue-100 text-blue-700" : "bg-amber-100 text-amber-700"
                )}>
                  Verified
                </span>
              </div>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-tight mt-1">Multi-Cell Post-Stratification</p>
            </div>
          </div>

          {/* Confidence Level */}
          <div className="bg-slate-50 border border-slate-100 p-6 rounded-3xl flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Confidence Interval</span>
              <div className="w-7 h-7 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center text-xs font-bold">
                <ShieldCheck size={14} />
              </div>
            </div>
            <div>
              <p className="text-2xl font-black text-slate-800">{aggregates.confidenceLevel}%</p>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-tight mt-1">Standard Normal Confidence</p>
            </div>
          </div>

          {/* Margin of Error */}
          <div className="bg-slate-50 border border-slate-100 p-6 rounded-3xl flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Margin Of Error</span>
              <div className="w-7 h-7 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center text-xs font-bold">
                <Scale size={14} />
              </div>
            </div>
            <div>
              <p className="text-2xl font-black text-slate-800">±{aggregates.marginOfError}%</p>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-tight mt-1">Statistical variance indicator</p>
            </div>
          </div>
        </div>

        {/* Interactive Inner Tab Selector */}
        <div className="flex border-b border-slate-100 mb-8 overflow-x-auto pb-1 gap-2 custom-scrollbar">
          {[
            { id: 'summary', label: 'Executive Summary', icon: FileText },
            { id: 'demographics', label: 'Demographic Aggregates', icon: UserCheck },
            { id: 'regions', label: 'Regional Insights', icon: Map },
            { id: 'methodology', label: 'Methodology & Policy', icon: BookOpen },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={cn(
                "flex items-center gap-2 px-5 py-3 rounded-t-2xl text-[10px] font-black uppercase tracking-widest transition-all whitespace-nowrap border-b-2 -mb-1",
                activeTab === tab.id 
                  ? "border-nigeria-blue text-nigeria-blue bg-blue-50/50" 
                  : "border-transparent text-slate-400 hover:text-slate-700"
              )}
            >
              <tab.icon size={13} />
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab Content Panels with motion transitions */}
        <div className="min-h-[250px]">
          <AnimatePresence mode="wait">
            {activeTab === 'summary' && (
              <motion.div
                key="summary-tab"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.15 }}
                className="space-y-6"
              >
                <div className="bg-slate-50 border border-slate-100 p-6 md:p-8 rounded-3xl">
                  <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-3">Pulse Question Evaluated</h3>
                  <p className="text-lg font-black text-slate-800 leading-snug mb-4">"{aggregates.question}"</p>
                  <p className="text-slate-600 text-sm leading-relaxed font-medium mb-2">
                    {aggregates.executiveSummary}
                  </p>
                  <div className="flex items-center gap-2 mt-4 text-[10px] font-black uppercase tracking-widest text-slate-400">
                    <Activity size={12} className="text-emerald-500" />
                    Dataset updated: {new Date(aggregates.updatedAt).toLocaleDateString()} at {new Date(aggregates.updatedAt).toLocaleTimeString()}
                  </div>
                </div>

                {/* Options Breakdown visual bar list */}
                <div>
                  <h3 className="text-xs font-black text-slate-800 uppercase tracking-widest mb-4">Statistical Choice Distribution</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {aggregates.optionsBreakdown.map((item, idx) => (
                      <div key={idx} className="bg-white border border-slate-100 p-5 rounded-2xl shadow-3xs flex flex-col justify-between">
                        <div className="flex justify-between items-start gap-4 mb-3">
                          <p className="text-xs font-bold text-slate-700 line-clamp-2">{item.optionText}</p>
                          <span className="text-xs font-black text-slate-800 bg-slate-100 px-2 py-1 rounded-lg">
                            {item.percentage}%
                          </span>
                        </div>
                        <div className="space-y-1.5">
                          <div className="h-2 bg-slate-50 border border-slate-100 rounded-full overflow-hidden">
                            <motion.div 
                              initial={{ width: 0 }}
                              animate={{ width: `${item.percentage}%` }}
                              className="h-full bg-emerald-500 rounded-full"
                            />
                          </div>
                          <div className="flex justify-between text-[9px] font-bold text-slate-400 uppercase tracking-wider">
                            <span>Unweighted Count</span>
                            <span>{item.voteCount.toLocaleString()} voices</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}

            {activeTab === 'demographics' && (
              <motion.div
                key="demographics-tab"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.15 }}
                className="grid grid-cols-1 md:grid-cols-2 gap-6"
              >
                {/* Age Range Distribution */}
                <div className="bg-slate-50 border border-slate-100 p-6 rounded-3xl">
                  <h3 className="text-xs font-black text-slate-800 uppercase tracking-widest mb-5 flex items-center justify-between">
                    <span>Age cohort allocation</span>
                    <span className="text-[9px] text-slate-400 font-bold uppercase">Sample Weighted</span>
                  </h3>
                  <div className="space-y-4">
                    {Object.entries(aggregates.demographics.ageRange).map(([cohort, count]) => {
                      const totalCohortCount = (Object.values(aggregates.demographics.ageRange) as number[]).reduce((a, b) => a + b, 0);
                      const percentage = totalCohortCount > 0 ? ((Number(count) / totalCohortCount) * 100).toFixed(1) : '0';
                      return (
                        <div key={cohort} className="space-y-1">
                          <div className="flex justify-between text-xs font-bold text-slate-600">
                            <span>{cohort}</span>
                            <span>{percentage}%</span>
                          </div>
                          <div className="h-2 bg-white border border-slate-100 rounded-full overflow-hidden">
                            <div className="h-full bg-blue-500 rounded-full" style={{ width: `${percentage}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Employment Status Distribution */}
                <div className="bg-slate-50 border border-slate-100 p-6 rounded-3xl">
                  <h3 className="text-xs font-black text-slate-800 uppercase tracking-widest mb-5 flex items-center justify-between">
                    <span>Economic profiles</span>
                    <span className="text-[9px] text-slate-400 font-bold uppercase font-medium">Sample Weighted</span>
                  </h3>
                  <div className="space-y-4">
                    {Object.entries(aggregates.demographics.employmentStatus || {}).map(([status, count]) => {
                      const totalCount = (Object.values(aggregates.demographics.employmentStatus || {}) as number[]).reduce((a, b) => a + b, 0);
                      const percentage = totalCount > 0 ? ((Number(count) / totalCount) * 100).toFixed(1) : '0';
                      return (
                        <div key={status} className="space-y-1">
                          <div className="flex justify-between text-xs font-bold text-slate-600">
                            <span>{status}</span>
                            <span>{percentage}%</span>
                          </div>
                          <div className="h-2 bg-white border border-slate-100 rounded-full overflow-hidden">
                            <div className="h-full bg-purple-500 rounded-full" style={{ width: `${percentage}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Gender Representation */}
                <div className="bg-slate-50 border border-slate-100 p-6 rounded-3xl md:col-span-2">
                  <h3 className="text-xs font-black text-slate-800 uppercase tracking-widest mb-4">Sample Gender Profile</h3>
                  <div className="grid grid-cols-3 gap-4">
                    {Object.entries(aggregates.demographics.gender).map(([gender, count]) => {
                      const totalCount = (Object.values(aggregates.demographics.gender) as number[]).reduce((a, b) => a + b, 0);
                      const percentage = totalCount > 0 ? ((Number(count) / totalCount) * 100).toFixed(1) : '0';
                      return (
                        <div key={gender} className="bg-white p-4 rounded-2xl border border-slate-100/80 text-center">
                          <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1">{gender}</p>
                          <p className="text-xl font-black text-slate-800">{percentage}%</p>
                          <p className="text-[9px] font-bold text-slate-400 uppercase tracking-tight mt-1">{count.toLocaleString()} cases</p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </motion.div>
            )}

            {activeTab === 'regions' && (
              <motion.div
                key="regions-tab"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.15 }}
                className="space-y-6"
              >
                <div className="bg-slate-50 border border-slate-100 rounded-3xl overflow-hidden">
                  <div className="p-6 border-b border-slate-150">
                    <h3 className="text-xs font-black text-slate-800 uppercase tracking-widest">Regional Mindshare Breakdown</h3>
                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">Comparing geographic clusters and major preference metrics</p>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {aggregates.regionalInsights.map((region, idx) => (
                      <div key={idx} className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white/40 hover:bg-white transition-colors">
                        <div className="space-y-1">
                          <p className="text-sm font-black text-slate-800">{region.regionName}</p>
                          <p className="text-xs text-slate-500 font-semibold flex items-center gap-1">
                            Dominant: <span className="text-slate-800 font-black">{region.topOption}</span>
                          </p>
                        </div>
                        <div className="flex items-center gap-6">
                          <div className="text-left sm:text-right">
                            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Zone Mood</p>
                            <span className={cn(
                              "text-[10px] font-black px-2.5 py-1 rounded-full uppercase tracking-tighter mt-1 inline-block",
                              region.dominantSentiment.includes('Positive') || region.dominantSentiment.includes('Optim') ? "bg-emerald-50 text-emerald-700" :
                              region.dominantSentiment.includes('Critical') || region.dominantSentiment.includes('Skept') ? "bg-rose-50 text-rose-700" :
                              "bg-slate-100 text-slate-700"
                            )}>
                              {region.dominantSentiment}
                            </span>
                          </div>
                          <div className="text-left sm:text-right w-24">
                            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Sample Weight</p>
                            <p className="text-sm font-black text-slate-800 mt-1">{region.participationWeight}%</p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}

            {activeTab === 'methodology' && (
              <motion.div
                key="methodology-tab"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.15 }}
                className="grid grid-cols-1 lg:grid-cols-2 gap-6"
              >
                {/* Methodological Details */}
                <div className="bg-slate-50 border border-slate-100 p-6 md:p-8 rounded-3xl flex flex-col justify-between">
                  <div className="space-y-4">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                        <FileText size={16} />
                      </div>
                      <h3 className="text-sm font-black text-slate-800 uppercase tracking-widest">Academic & Methodological Framework</h3>
                    </div>
                    <p className="text-slate-600 text-xs leading-relaxed font-semibold">
                      {aggregates.methodologicalNotes}
                    </p>
                  </div>
                  <div className="mt-6 pt-6 border-t border-slate-200/60 flex items-center gap-2 text-[10px] font-black text-slate-400 uppercase tracking-wider">
                    <CheckCircle2 size={12} className="text-emerald-500" />
                    Double-blind metadata scrubbing active
                  </div>
                </div>

                {/* Policy Implications */}
                <div className="bg-slate-50 border border-slate-100 p-6 md:p-8 rounded-3xl flex flex-col justify-between">
                  <div className="space-y-4">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                        <Percent size={16} />
                      </div>
                      <h3 className="text-sm font-black text-slate-800 uppercase tracking-widest">Civic & Policy Implication vectors</h3>
                    </div>
                    <p className="text-slate-600 text-xs leading-relaxed font-semibold">
                      {aggregates.policyImplications}
                    </p>
                  </div>
                  <div className="mt-6 pt-6 border-t border-slate-200/60 flex items-center gap-2 text-[10px] font-black text-slate-400 uppercase tracking-wider">
                    <Info size={12} className="text-blue-500" />
                    Generated via public pulse aggregate consensus
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
