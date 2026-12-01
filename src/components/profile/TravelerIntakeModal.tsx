import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { usePrayana } from '../../context/PrayanaContext';
import {
  checkUsernameAvailability,
  computeAgeFromDob,
  isValidUsername,
  sanitizeUsername,
} from '../../services/firebase';
import {
  checkWebBluetoothDiagnostics,
  connectBleHeartRateDevice,
  requestBleDevicePromise,
  WebBluetoothDiagnostics,
} from '../../services/bleHealthService';
import {
  searchMedicalConditions,
  classifyCustomCondition,
  MedicalConditionApiItem
} from '../../services/apiClient';
import { 
  TravelerProfile, 
  MobilityLevel, 
  MedicalFlag, 
  DietaryTag,
  MedicalConditionItem
} from '../../types';
import { 
  X, 
  Check, 
  ArrowRight, 
  AlertTriangle, 
  Activity, 
  ShieldCheck, 
  Watch, 
  Sliders, 
  Compass,
  Heart,
  Search,
  Plus,
  AtSign,
  Send,
  LogOut,
  UserPlus,
} from 'lucide-react';

const MOBILITY_OPTIONS: MobilityLevel[] = [
  'Full Mobility',
  'Assisted',
  'Wheelchair-Accessible',
];

const MEDICAL_FLAG_OPTIONS: MedicalFlag[] = [
  'Diabetes',
  'High Blood Pressure',
  'Asthma',
  'Heart Condition',
  'Knee / Joint Pain',
  'Motion Sickness',
  'Vertigo / Heights',
];

const DIETARY_ALLERGY_OPTIONS: DietaryTag[] = [
  'Vegetarian',
  'Vegan',
  'Eggetarian',
  'Jain',
  'Halal',
  'Gluten-Free',
  'Lactose-Free',
  'Nut Allergy',
  'Shellfish Allergy',
  'Calorie-Deficit / Weight Loss',
  'Low-Carb / Keto',
  'High-Protein',
  'Low-Sugar',
  'Low-Sodium',
];

const LANDSCAPE_OPTIONS = [
  'Highland Trails & Mist',
  'Heritage Ruins & Stone Temples',
  'Riverfront Ghats & Waterways',
  'Artisan Quarters & Markets',
  'Tranquil Forests & Estates',
];

export const TravelerIntakeModal: React.FC = () => {
  const { 
    isIntakeModalOpen, 
    setIsIntakeModalOpen, 
    isPrimaryOnboarding,
    setIsPrimaryOnboarding,
    onboardingPrefill,
    setOnboardingPrefill,
    currentUser,
    logoutUser,
    editingTravelerId, 
    setEditingTravelerId,
    travelers, 
    addTraveler, 
    updateTraveler,
    registerPrimarySelfProfile,
    intakeMode,
    setIntakeMode,
    lookupUsernameHandle,
    sendInviteByUsername,
  } = usePrayana();

  const [step, setStep] = useState<number>(1);

  const editingTarget = editingTravelerId ? travelers.find(t => t.id === editingTravelerId) : null;
  const hasAnyPrimarySelf = travelers.some(t => t.isPrimarySelf);
  const isSelfProfileFlow = Boolean(
    editingTarget?.isPrimarySelf ||
    (editingTarget?.isPrimary && !hasAnyPrimarySelf) ||
    isPrimaryOnboarding ||
    (!editingTravelerId && travelers.length === 0)
  );
  const lockMandatoryOnboarding = Boolean(isPrimaryOnboarding && travelers.length === 0);

  // Form State
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [dob, setDob] = useState('1996-05-15');
  const [age, setAge] = useState<number>(30);
  const [gender, setGender] = useState<'Male' | 'Female' | 'Other' | 'Prefer not to say' | undefined>(undefined);
  const [usernameStatus, setUsernameStatus] = useState<{
    checking: boolean;
    available: boolean | null;
    reason?: string;
  }>({ checking: false, available: null });
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Connect by @username Tab State
  const [friendHandleInput, setFriendHandleInput] = useState('');
  const [friendLookupState, setFriendLookupState] = useState<{
    loading: boolean;
    found: { uid: string; username: string; displayName: string } | null;
    error: string | null;
    sentMessage: string | null;
  }>({ loading: false, found: null, error: null, sentMessage: null });
  const [mobility, setMobility] = useState<MobilityLevel>('Full Mobility');
  const [medicalFlags, setMedicalFlags] = useState<MedicalFlag[]>([]);
  const [dietaryTags, setDietaryTags] = useState<DietaryTag[]>([]);
  const [medicalDetails, setMedicalDetails] = useState<MedicalConditionItem[]>([]);
  const [customDietaryKeywords, setCustomDietaryKeywords] = useState<string[]>([]);

  // Live Search State for Medical (Step 1) & Dietary (Step 2)
  const [medQuery, setMedQuery] = useState('');
  const [medResults, setMedResults] = useState<MedicalConditionApiItem[]>([]);
  const [isSearchingMed, setIsSearchingMed] = useState(false);
  const [isClassifyingMed, setIsClassifyingMed] = useState(false);

  const [dietQuery, setDietQuery] = useState('');
  const [dietResults, setDietResults] = useState<MedicalConditionApiItem[]>([]);
  const [isSearchingDiet, setIsSearchingDiet] = useState(false);
  const [isClassifyingDiet, setIsClassifyingDiet] = useState(false);

  const [vibeProfile, setVibeProfile] = useState('Architectural Heritage & Photography');
  const [landscapePreferences, setLandscapePreferences] = useState<string[]>([
    'Heritage Ruins & Stone Temples',
  ]);
  const [crowdTolerance, setCrowdTolerance] = useState<'Low / Solitary' | 'Moderate / Standard' | 'High / Festive'>('Moderate / Standard');
  const [pacingPreference, setPacingPreference] = useState<'Slow & Restful' | 'Balanced' | 'High Exertion'>('Balanced');

  // Contact & Insurance
  const [emergencyName, setEmergencyName] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [emergencyRelation, setEmergencyRelation] = useState('');
  const [guardianName, setGuardianName] = useState('');
  const [guardianPhone, setGuardianPhone] = useState('');
  const [insuranceId, setInsuranceId] = useState('');

  // Wearable Pairing State (honest default: UNPAIRED until live BLE or explicit simulator)
  const [fitbandConnected, setFitbandConnected] = useState<boolean>(false);
  const [wearableStatus, setWearableStatus] = useState<'UNPAIRED' | 'BLE_CONNECTED' | 'BLE_LOCKED' | 'SIMULATED'>('UNPAIRED');
  const [bleDeviceName, setBleDeviceName] = useState<string | undefined>(undefined);
  const [isPairingSim, setIsPairingSim] = useState<boolean>(false);
  const [pairingError, setPairingError] = useState<string | null>(null);
  const [bleDiag, setBleDiag] = useState<WebBluetoothDiagnostics | null>(null);

  useEffect(() => {
    if (!isIntakeModalOpen) return;
    let active = true;
    checkWebBluetoothDiagnostics().then((diag) => {
      if (active) setBleDiag(diag);
    });
    return () => {
      active = false;
    };
  }, [isIntakeModalOpen]);

  // Debounced live search: Medical Conditions (100+ catalog)
  useEffect(() => {
    if (!isIntakeModalOpen || step !== 1) return;
    if (!medQuery.trim()) {
      setMedResults([]);
      return;
    }
    let cancelled = false;
    setIsSearchingMed(true);
    const t = setTimeout(async () => {
      const res = await searchMedicalConditions(medQuery.trim(), 'medical');
      if (!cancelled) {
        setMedResults(res?.results || []);
        setIsSearchingMed(false);
      }
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [medQuery, isIntakeModalOpen, step]);

  // Debounced live search: Dietary & Allergies
  useEffect(() => {
    if (!isIntakeModalOpen || step !== 2) return;
    if (!dietQuery.trim()) {
      setDietResults([]);
      return;
    }
    let cancelled = false;
    setIsSearchingDiet(true);
    const t = setTimeout(async () => {
      const res = await searchMedicalConditions(dietQuery.trim(), 'dietary');
      if (!cancelled) {
        setDietResults(res?.results || []);
        setIsSearchingDiet(false);
      }
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [dietQuery, isIntakeModalOpen, step]);

  // Auto-compute age from DOB whenever DOB is provided
  useEffect(() => {
    if (dob && /^\d{4}-\d{2}-\d{2}$/.test(dob)) {
      setAge(computeAgeFromDob(dob, age));
    }
  }, [dob]);

  // Debounced @username availability verification for Primary Self Profile
  useEffect(() => {
    if (!isIntakeModalOpen || !isSelfProfileFlow) return;
    const clean = sanitizeUsername(username);
    if (!clean) {
      setUsernameStatus({ checking: false, available: null });
      return;
    }
    if (!isValidUsername(clean)) {
      setUsernameStatus({
        checking: false,
        available: false,
        reason: '3–24 lowercase chars (a–z, 0–9, _)',
      });
      return;
    }
    let cancelled = false;
    setUsernameStatus({ checking: true, available: null });
    const t = setTimeout(async () => {
      const res = await checkUsernameAvailability(clean, currentUser?.uid);
      if (!cancelled) {
        setUsernameStatus({
          checking: false,
          available: res.available,
          reason: res.reason,
        });
      }
    }, 280);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [username, isIntakeModalOpen, isSelfProfileFlow, currentUser?.uid]);

  // Load existing traveler data or Primary Onboarding prefill
  useEffect(() => {
    setFormError(null);
    setFriendHandleInput('');
    setFriendLookupState({ loading: false, found: null, error: null, sentMessage: null });

    if (editingTravelerId) {
      const existing = travelers.find(t => t.id === editingTravelerId);
      if (existing) {
        setIntakeMode('MANUAL');
        setName(existing.name);
        setUsername(existing.username || '');
        const existingDob = existing.dob || '';
        setDob(existingDob);
        setAge(existingDob ? computeAgeFromDob(existingDob, existing.age) : existing.age);
        setGender(existing.gender);
        setMobility(existing.mobility);
        setMedicalFlags(existing.medicalFlags);
        setDietaryTags(existing.dietaryTags);
        setMedicalDetails(existing.medicalDetails || []);
        setCustomDietaryKeywords(existing.customDietaryKeywords || []);
        setVibeProfile(existing.vibeProfile);
        setLandscapePreferences(existing.landscapePreferences || ['Heritage Ruins & Stone Temples']);
        setCrowdTolerance(existing.crowdTolerance || 'Moderate / Standard');
        setPacingPreference(existing.pacingPreference || 'Balanced');
        setEmergencyName(existing.emergencyContact.name);
        setEmergencyPhone(existing.emergencyContact.phone);
        setEmergencyRelation(existing.emergencyContact.relation);
        setGuardianName(existing.localGuardian?.name || '');
        setGuardianPhone(existing.localGuardian?.phone || '');
        setInsuranceId(existing.travelInsuranceId);
        setFitbandConnected(existing.fitbandConnected);
        setWearableStatus(
          existing.wearableStatus ?? (existing.fitbandConnected ? 'BLE_CONNECTED' : 'UNPAIRED')
        );
        setBleDeviceName(existing.bleDeviceName);
        setPairingError(null);
      }
    } else {
      const prefillName = isPrimaryOnboarding
        ? (onboardingPrefill?.name || currentUser?.displayName || currentUser?.email?.split('@')[0] || '')
        : '';
      const defaultAge = isPrimaryOnboarding && onboardingPrefill?.age ? onboardingPrefill.age : 28;
      const defaultDobYear = new Date().getFullYear() - defaultAge;
      setName(prefillName);
      setUsername(
        isSelfProfileFlow && prefillName
          ? sanitizeUsername(prefillName).slice(0, 20)
          : ''
      );
      setDob(isSelfProfileFlow ? `${defaultDobYear}-05-15` : '');
      setAge(defaultAge);
      setGender(undefined);
      setMobility(isPrimaryOnboarding && onboardingPrefill?.mobility ? onboardingPrefill.mobility : 'Full Mobility');
      setMedicalFlags([]);
      setDietaryTags([]);
      setMedicalDetails([]);
      setCustomDietaryKeywords([]);
      setMedQuery('');
      setDietQuery('');
      setVibeProfile('Cultural Explorer');
      setLandscapePreferences(['Heritage Ruins & Stone Temples']);
      setCrowdTolerance('Moderate / Standard');
      setPacingPreference('Balanced');
      setEmergencyName('');
      setEmergencyPhone('');
      setEmergencyRelation('');
      setGuardianName('');
      setGuardianPhone('');
      setInsuranceId(`POL-PRYN-${Math.floor(1000 + Math.random() * 9000)}`);
      setFitbandConnected(false);
      setWearableStatus('UNPAIRED');
      setBleDeviceName(undefined);
      setPairingError(null);
    }
    setStep(1);
  }, [editingTravelerId, isIntakeModalOpen, isPrimaryOnboarding, onboardingPrefill]);

  if (!isIntakeModalOpen) return null;

  const toggleMedicalFlag = (flag: MedicalFlag) => {
    setMedicalFlags(prev =>
      prev.includes(flag) ? prev.filter(f => f !== flag) : [...prev, flag]
    );
  };

  const toggleDietaryTag = (tag: DietaryTag) => {
    setDietaryTags(prev =>
      prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag]
    );
  };

  const toggleLandscape = (opt: string) => {
    setLandscapePreferences(prev =>
      prev.includes(opt) ? prev.filter(o => o !== opt) : [...prev, opt]
    );
  };

  const handleAddMedicalItem = (item: MedicalConditionApiItem) => {
    if (!medicalFlags.includes(item.name)) {
      setMedicalFlags(prev => [...prev, item.name]);
    }
    setMedicalDetails(prev => {
      if (prev.some(d => d.name === item.name)) return prev;
      return [...prev, item];
    });
    setMedQuery('');
    setMedResults([]);
  };

  const handleClassifyCustomMedical = async () => {
    const q = medQuery.trim();
    if (!q) return;
    setIsClassifyingMed(true);
    try {
      const classified = await classifyCustomCondition(q, 'medical');
      if (classified) {
        handleAddMedicalItem(classified);
      } else {
        handleAddMedicalItem({
          id: `custom-${Date.now()}`,
          name: q,
          category: 'medical',
          subcategory: 'Custom Entry',
          aliases: [],
          c_card: 0.3,
          c_resp: 0.2,
          c_mob: 0.3,
          dietary_keywords: [],
          recommended_kit_items: ['Personal medical directive'],
          route_advisory: 'Custom condition added; monitor pacing.',
          source: 'local_custom',
        });
      }
    } finally {
      setIsClassifyingMed(false);
    }
  };

  const handleAddDietaryItem = (item: MedicalConditionApiItem) => {
    if (!dietaryTags.includes(item.name)) {
      setDietaryTags(prev => [...prev, item.name]);
    }
    if (item.dietary_keywords?.length) {
      setCustomDietaryKeywords(prev =>
        Array.from(new Set([...prev, ...item.dietary_keywords]))
      );
    }
    setMedicalDetails(prev => {
      if (prev.some(d => d.name === item.name)) return prev;
      return [...prev, item];
    });
    setDietQuery('');
    setDietResults([]);
  };

  const handleClassifyCustomDietary = async () => {
    const q = dietQuery.trim();
    if (!q) return;
    setIsClassifyingDiet(true);
    try {
      const classified = await classifyCustomCondition(q, 'dietary');
      if (classified) {
        handleAddDietaryItem(classified);
      } else {
        const kw = q.toLowerCase().replace(/allergy|intolerance|free|diet/g, '').trim() || q.toLowerCase();
        handleAddDietaryItem({
          id: `custom-diet-${Date.now()}`,
          name: q,
          category: 'dietary',
          subcategory: 'Custom Allergen',
          aliases: [],
          c_card: 0,
          c_resp: 0,
          c_mob: 0,
          dietary_keywords: [kw],
          recommended_kit_items: ['Allergen alert card'],
          route_advisory: 'Added to Tesseract OCR screening.',
          source: 'local_custom',
        });
      }
    } finally {
      setIsClassifyingDiet(false);
    }
  };

  const handlePairFitband = async (preRequestedDevicePromise?: Promise<any>) => {
    setIsPairingSim(true);
    setPairingError(null);
    try {
      const handle = await connectBleHeartRateDevice(
        () => {},
        () => {},
        preRequestedDevicePromise
      );
      if (!handle) return;
      setBleDeviceName(handle.deviceName);
      if (handle.status === 'BLE_PROPRIETARY_LOCKED') {
        setFitbandConnected(false);
        setWearableStatus('BLE_LOCKED');
      } else {
        setFitbandConnected(true);
        setWearableStatus('BLE_CONNECTED');
      }
    } catch (err: any) {
      setPairingError(err?.message || 'Unable to pair Web Bluetooth Heart Rate sensor.');
    } finally {
      setIsPairingSim(false);
    }
  };

  const handleToggleSimulator = () => {
    setPairingError(null);
    if (wearableStatus === 'SIMULATED') {
      setWearableStatus('UNPAIRED');
      setFitbandConnected(false);
      setBleDeviceName(undefined);
    } else {
      setWearableStatus('SIMULATED');
      setFitbandConnected(false);
      setBleDeviceName('MANUAL_SIMULATOR');
    }
  };

  const validateStep1 = (): boolean => {
    setFormError(null);
    if (!name.trim()) {
      setFormError('Full legal name is required.');
      return false;
    }
    if (isSelfProfileFlow) {
      const clean = sanitizeUsername(username);
      if (!isValidUsername(clean)) {
        setFormError('Choose a unique @username (3–24 lowercase letters, numbers, or underscores).');
        return false;
      }
      if (usernameStatus.available === false) {
        setFormError(usernameStatus.reason || `@${clean} is already taken.`);
        return false;
      }
      if (!dob || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) {
        setFormError('Please provide your Date of Birth (DOB).');
        return false;
      }
    }
    return true;
  };

  const handleLookupFriend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = sanitizeUsername(friendHandleInput);
    if (!isValidUsername(clean)) {
      setFriendLookupState({
        loading: false,
        found: null,
        error: 'Enter a valid 3–24 character @username (a–z, 0–9, _).',
        sentMessage: null,
      });
      return;
    }
    if (!currentUser || currentUser.isDemo) {
      setFriendLookupState({
        loading: false,
        found: null,
        error: 'Demo Session: Sign in with a real Firebase account to look up and invite @username users.',
        sentMessage: null,
      });
      return;
    }
    setFriendLookupState({ loading: true, found: null, error: null, sentMessage: null });
    try {
      const found = await lookupUsernameHandle(clean);
      if (!found) {
        setFriendLookupState({
          loading: false,
          found: null,
          error: `No Prayana traveler found for @${clean}.`,
          sentMessage: null,
        });
      } else {
        setFriendLookupState({ loading: false, found, error: null, sentMessage: null });
      }
    } catch (err: any) {
      setFriendLookupState({
        loading: false,
        found: null,
        error: err?.message || 'Unable to look up @username.',
        sentMessage: null,
      });
    }
  };

  const handleSendFriendInvite = async () => {
    if (!friendLookupState.found) return;
    setFriendLookupState(prev => ({ ...prev, loading: true, error: null, sentMessage: null }));
    try {
      const inv = await sendInviteByUsername(friendLookupState.found.username);
      setFriendLookupState(prev => ({
        ...prev,
        loading: false,
        sentMessage: `Invite sent to @${inv.toUsername}. They can accept it from their PROFILES hub.`,
      }));
    } catch (err: any) {
      setFriendLookupState(prev => ({
        ...prev,
        loading: false,
        error: err?.message || 'Could not send invite.',
      }));
    }
  };

  const handleSave = async () => {
    if (!validateStep1() || isSubmitting) return;
    setIsSubmitting(true);
    setFormError(null);

    const computedAge = dob ? computeAgeFromDob(dob, age) : age;

    try {
      if (isSelfProfileFlow) {
        await registerPrimarySelfProfile(
          {
            name: name.trim(),
            username: sanitizeUsername(username),
            dob,
            age: computedAge,
            gender,
            mobility,
            medicalFlags,
            dietaryTags,
            medicalDetails,
            customDietaryKeywords,
            isPrimarySelf: true,
            isPrimary: true,
            vibeProfile,
            landscapePreferences,
            crowdTolerance,
            pacingPreference,
            fitbandConnected,
            wearableStatus,
            bleDeviceName,
            travelInsuranceId: insuranceId || `POL-PRYN-${Math.floor(1000 + Math.random() * 9000)}`,
            emergencyContact: {
              name: emergencyName || 'Emergency Primary',
              phone: emergencyPhone || '+91 98000 00000',
              relation: emergencyRelation || 'Family',
            },
            localGuardian: guardianName ? { name: guardianName, phone: guardianPhone } : undefined,
            vitals: editingTarget?.vitals || {
              heartRate: 72,
              spO2: 99,
              steps: 4500,
              strainLevel: 'LOW',
              ambientWbgt: 26.5,
              lastSync: 'just now',
            },
          },
          editingTravelerId
        );
      } else if (editingTravelerId) {
        updateTraveler(editingTravelerId, {
          name: name.trim(),
          dob: dob || undefined,
          age: computedAge,
          gender,
          mobility,
          medicalFlags,
          dietaryTags,
          medicalDetails,
          customDietaryKeywords,
          vibeProfile,
          landscapePreferences,
          crowdTolerance,
          pacingPreference,
          fitbandConnected,
          wearableStatus,
          bleDeviceName,
          travelInsuranceId: insuranceId,
          emergencyContact: {
            name: emergencyName || 'Emergency Primary',
            phone: emergencyPhone || '+91 98000 00000',
            relation: emergencyRelation || 'Family',
          },
          localGuardian: guardianName ? { name: guardianName, phone: guardianPhone } : undefined,
        });
      } else {
        const newId = `traveler-${Date.now()}`;
        const newTraveler: TravelerProfile = {
          id: newId,
          name: name.trim(),
          dob: dob || undefined,
          age: computedAge,
          gender,
          mobility,
          medicalFlags,
          dietaryTags,
          medicalDetails,
          customDietaryKeywords,
          isPrimary: false,
          vibeProfile,
          landscapePreferences,
          crowdTolerance,
          pacingPreference,
          fitbandConnected,
          wearableStatus,
          bleDeviceName,
          travelInsuranceId: insuranceId || `POL-PRYN-${Math.floor(1000 + Math.random() * 9000)}`,
          emergencyContact: {
            name: emergencyName || 'Primary Contact',
            phone: emergencyPhone || '+91 98450 00000',
            relation: emergencyRelation || 'Family',
          },
          localGuardian: guardianName ? { name: guardianName, phone: guardianPhone } : undefined,
          vitals: {
            heartRate: 72,
            spO2: 99,
            steps: 4500,
            strainLevel: 'LOW',
            ambientWbgt: 26.5,
            lastSync: 'just now',
          },
        };
        addTraveler(newTraveler);
      }

      setIsPrimaryOnboarding(false);
      setOnboardingPrefill(null);
      setIsIntakeModalOpen(false);
      setEditingTravelerId(null);
      setIntakeMode('MANUAL');
    } catch (err: any) {
      setFormError(err?.message || 'Unable to save profile.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const hasAllergiesSelected = dietaryTags.some(t => 
    t.includes('Allergy') || t === 'Gluten-Free' || t.toLowerCase().includes('celiac') || t.toLowerCase().includes('intolerance')
  );

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 md:p-8 select-none">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => {
            if (lockMandatoryOnboarding) return;
            setIsIntakeModalOpen(false);
            setEditingTravelerId(null);
            setIntakeMode('MANUAL');
          }}
          className="absolute inset-0 prayana-backdrop"
        />

        {/* Modal Frame */}
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          transition={{ type: 'spring', damping: 28, stiffness: 280 }}
          data-lenis-prevent
          className="relative z-10 w-full max-w-2xl prayana-glass border border-[rgba(242,240,235,0.18)] shadow-2xl flex flex-col overflow-hidden text-ink-primary font-mono text-[13px]"
        >
          {/* Header */}
          <div className="p-5 border-b border-[rgba(242,240,235,0.12)] flex items-center justify-between gap-3 bg-[#161616]">
            <div className="min-w-0">
              <div className="text-[11px] text-ink-secondary tracking-widest uppercase">
                {isSelfProfileFlow && !editingTravelerId
                  ? 'YOUR TRAVEL PROFILE'
                  : editingTarget?.isPrimarySelf
                  ? 'YOUR TRAVEL PROFILE'
                  : 'TRAVEL COMPANION'}
              </div>
              <h2 className="font-serif text-2xl sm:text-3xl text-ink-primary tracking-tight mt-0.5 truncate">
                {editingTravelerId
                  ? `Edit ${name || 'Traveler'}`
                  : isSelfProfileFlow
                  ? `Welcome, ${name || currentUser?.displayName || 'Traveler'} — Set Up Your Profile`
                  : intakeMode === 'CONNECT'
                  ? 'Add Friend by @username'
                  : 'Add Co-Traveller'}
              </h2>
            </div>

            {lockMandatoryOnboarding ? (
              <button
                type="button"
                onClick={() => void logoutUser()}
                className="px-2.5 py-1.5 border border-semantic-hazard/50 bg-[#B91C1C]/10 text-semantic-hazard text-[11px] flex items-center gap-1 cursor-pointer shrink-0"
                title="Sign out to switch account"
              >
                <LogOut className="w-3 h-3" />
                <span>Sign Out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setIsPrimaryOnboarding(false);
                  setIsIntakeModalOpen(false);
                  setEditingTravelerId(null);
                  setIntakeMode('MANUAL');
                }}
                className="p-1.5 hover:bg-[#222222] transition-colors border border-[rgba(242,240,235,0.14)] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4 text-ink-secondary hover:text-ink-primary" />
              </button>
            )}
          </div>

          {/* Add Mode Toggle (only when adding a companion / friend, hidden for Primary Self setup or edits) */}
          {!editingTravelerId && !isSelfProfileFlow && (
            <div className="grid grid-cols-2 border-b border-[rgba(242,240,235,0.12)] bg-[#141414] text-[11px]">
              <button
                type="button"
                onClick={() => { setIntakeMode('MANUAL'); setFormError(null); }}
                className={`py-2.5 px-3 flex items-center justify-center gap-1.5 border-r border-[rgba(242,240,235,0.1)] cursor-pointer ${
                  intakeMode === 'MANUAL'
                    ? 'bg-ink-primary text-canvas font-bold'
                    : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Add Manually</span>
              </button>
              <button
                type="button"
                onClick={() => { setIntakeMode('CONNECT'); setFormError(null); }}
                className={`py-2.5 px-3 flex items-center justify-center gap-1.5 cursor-pointer ${
                  intakeMode === 'CONNECT'
                    ? 'bg-ink-primary text-canvas font-bold'
                    : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                <AtSign className="w-3.5 h-3.5" />
                <span>Invite by @username</span>
              </button>
            </div>
          )}

          {/* Mode A: Connect Existing User by @username */}
          {!editingTravelerId && !isSelfProfileFlow && intakeMode === 'CONNECT' ? (
            <div data-lenis-prevent className="p-6 space-y-4 overflow-y-auto overscroll-contain max-h-[65vh]">
              <p className="font-sans text-[13px] text-ink-secondary leading-relaxed">
                Look up an existing Prayana user by their unique <span className="font-mono text-ink-primary">@username</span> handle and send an Add Invite. Once they accept, their synced traveler profile appears in your Connected Friends list and Trip Wizard.
              </p>

              <form onSubmit={handleLookupFriend} className="flex items-stretch gap-2">
                <div className="flex-1 flex items-center bg-[#181818] border border-[rgba(242,240,235,0.2)] focus-within:border-ink-primary px-3">
                  <AtSign className="w-4 h-4 text-ink-muted shrink-0" />
                  <input
                    type="text"
                    value={friendHandleInput}
                    onChange={(e) => {
                      setFriendHandleInput(sanitizeUsername(e.target.value));
                      setFriendLookupState(prev => ({ ...prev, error: null, sentMessage: null, found: null }));
                    }}
                    placeholder="friend_username"
                    className="w-full bg-transparent p-2.5 text-ink-primary font-mono text-sm focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={friendLookupState.loading || !friendHandleInput.trim()}
                  className="mono-hud-btn px-4 py-2 bg-ink-primary text-canvas font-bold hover:bg-white flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>{friendLookupState.loading ? 'SEARCHING...' : 'FIND USER'}</span>
                </button>
              </form>

              {friendLookupState.error && (
                <div className="p-3 bg-semantic-hazard/10 border border-semantic-hazard/50 text-semantic-hazard text-[12px] flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{friendLookupState.error}</span>
                </div>
              )}

              {friendLookupState.sentMessage && (
                <div className="p-3 bg-semantic-nominal/10 border border-semantic-nominal/60 text-semantic-nominal text-[12px] flex items-center gap-2">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>{friendLookupState.sentMessage}</span>
                </div>
              )}

              {friendLookupState.found && (
                <div className="p-4 bg-[#161616] border border-ink-primary/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-[11px] text-semantic-nominal uppercase tracking-widest">
                      [ REGISTERED PRAYANA ACCOUNT FOUND ]
                    </div>
                    <div className="font-serif text-2xl text-ink-primary mt-0.5">
                      {friendLookupState.found.displayName}
                    </div>
                    <div className="font-mono text-[12px] text-ink-secondary">
                      @{friendLookupState.found.username}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleSendFriendInvite}
                    disabled={friendLookupState.loading || Boolean(friendLookupState.sentMessage)}
                    className="mono-hud-btn px-4 py-2 bg-ink-primary text-canvas font-bold hover:bg-white flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{friendLookupState.sentMessage ? 'INVITE SENT ✓' : 'SEND ADD INVITE'}</span>
                  </button>
                </div>
              )}

              <div className="pt-2 border-t border-[rgba(242,240,235,0.1)] flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setIsIntakeModalOpen(false);
                    setIntakeMode('MANUAL');
                  }}
                  className="mono-hud-btn px-4 py-1.5 border border-[rgba(242,240,235,0.2)] text-ink-secondary hover:text-ink-primary cursor-pointer"
                >
                  CLOSE
                </button>
              </div>
            </div>
          ) : (
          <>
          {/* Stepper Progress Bar */}
          <div className="grid grid-cols-4 border-b border-[rgba(242,240,235,0.08)] bg-[#141414] text-[11px] text-center">
            <div className={`py-2 border-r border-[rgba(242,240,235,0.08)] ${step >= 1 ? 'text-ink-primary font-bold bg-[#1C1C1C]' : 'text-ink-muted'}`}>
              01 // BASICS &amp; HEALTH
            </div>
            <div className={`py-2 border-r border-[rgba(242,240,235,0.08)] ${step >= 2 ? 'text-ink-primary font-bold bg-[#1C1C1C]' : 'text-ink-muted'}`}>
              02 // DIET &amp; FITNESS
            </div>
            <div className={`py-2 border-r border-[rgba(242,240,235,0.08)] ${step >= 3 ? 'text-ink-primary font-bold bg-[#1C1C1C]' : 'text-ink-muted'}`}>
              03 // TRAVEL STYLE
            </div>
            <div className={`py-2 ${step >= 4 ? 'text-ink-primary font-bold bg-[#1C1C1C]' : 'text-ink-muted'}`}>
              04 // SAFETY &amp; WATCH
            </div>
          </div>

          {formError && (
            <div className="mx-6 mt-4 p-2.5 bg-[#261515] border border-semantic-hazard/50 text-semantic-hazard text-[12px] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* Step 1: Basics, Walking Comfort & Health Conditions */}
          {step === 1 && (
            <div data-lenis-prevent className="p-6 space-y-5 overflow-y-auto overscroll-contain max-h-[60vh]">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] text-ink-muted uppercase tracking-widest mb-1.5">
                    FULL NAME *
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      setFormError(null);
                    }}
                    placeholder="e.g. Aarav Rao"
                    className="w-full bg-[#181818] border border-[rgba(242,240,235,0.15)] p-2 text-ink-primary font-sans text-sm focus:border-ink-primary focus:outline-none"
                  />
                </div>

                {isSelfProfileFlow && (
                  <div>
                    <div className="flex items-center justify-between text-[11px] uppercase tracking-widest mb-1.5">
                      <span className="text-ink-muted">UNIQUE @USERNAME *</span>
                      {usernameStatus.checking ? (
                        <span className="text-ink-muted">CHECKING...</span>
                      ) : usernameStatus.available === true ? (
                        <span className="text-semantic-nominal font-bold">[ ✓ AVAILABLE ]</span>
                      ) : usernameStatus.available === false ? (
                        <span className="text-semantic-hazard font-bold">[ ✕ {usernameStatus.reason || 'UNAVAILABLE'} ]</span>
                      ) : null}
                    </div>
                    <div className="flex items-center bg-[#181818] border border-[rgba(242,240,235,0.15)] focus-within:border-ink-primary px-2">
                      <span className="text-ink-muted font-mono">@</span>
                      <input
                        type="text"
                        value={username}
                        onChange={(e) => {
                          setUsername(sanitizeUsername(e.target.value));
                          setFormError(null);
                        }}
                        placeholder="aarav_chen"
                        className="w-full bg-transparent p-2 text-ink-primary font-mono text-sm focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between text-[11px] text-ink-muted uppercase tracking-widest mb-1.5">
                    <span>DATE OF BIRTH (DOB) {isSelfProfileFlow ? '*' : '(OPTIONAL)'}</span>
                    {dob && <span className="text-ink-primary font-bold">AGE: {age} YRS</span>}
                  </div>
                  <input
                    type="date"
                    value={dob}
                    max={new Date().toISOString().split('T')[0]}
                    onChange={(e) => {
                      setDob(e.target.value);
                      setFormError(null);
                    }}
                    className="w-full bg-[#181818] border border-[rgba(242,240,235,0.15)] p-2 text-ink-primary font-mono focus:border-ink-primary focus:outline-none"
                  />
                </div>

                {!isSelfProfileFlow && (
                  <div>
                    <label className="block text-[11px] text-ink-muted uppercase tracking-widest mb-1.5">
                      AGE (YEARS)
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="110"
                      value={age}
                      onChange={(e) => setAge(Number(e.target.value))}
                      className="w-full bg-[#181818] border border-[rgba(242,240,235,0.15)] p-2 text-ink-primary font-mono focus:border-ink-primary focus:outline-none"
                    />
                  </div>
                )}
              </div>

              {/* Gender Pill Selector */}
              <div>
                <label className="block text-[11px] text-ink-muted uppercase tracking-widest mb-2">
                  GENDER (OPTIONAL)
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(['Male', 'Female', 'Other', 'Prefer not to say'] as const).map(opt => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setGender(prev => (prev === opt ? undefined : opt))}
                      className={`p-2 text-center border text-[11px] font-mono uppercase tracking-wider transition-colors duration-150 cursor-pointer ${
                        gender === opt
                          ? 'bg-ink-primary text-canvas border-ink-primary font-bold'
                          : 'bg-[#181818] text-ink-secondary border-[rgba(242,240,235,0.15)] hover:border-ink-primary'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              {/* Walking & Accessibility */}
              <div>
                <label className="block text-[11px] text-ink-muted uppercase tracking-widest mb-2">
                  WALKING COMFORT &amp; ACCESSIBILITY
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {MOBILITY_OPTIONS.map(opt => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setMobility(opt)}
                      className={`p-2.5 text-center border transition-colors duration-150 cursor-pointer ${
                        mobility === opt
                          ? 'border-ink-primary bg-[#222222] text-ink-primary font-bold'
                          : 'border-[rgba(242,240,235,0.1)] bg-[#161616] text-ink-secondary hover:border-ink-secondary'
                      }`}
                    >
                      <div className="text-[12px]">{opt}</div>
                      <div className="text-[11px] text-ink-muted mt-0.5">
                        {opt === 'Full Mobility' && 'Stairs & hills OK'}
                        {opt === 'Assisted' && 'Gentle paths & rests'}
                        {opt === 'Wheelchair-Accessible' && 'Step-free access'}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Health Conditions & Quick-Selects */}
              <div className="space-y-3">
                <label className="block text-[11px] text-ink-muted uppercase tracking-widest">
                  HEALTH CONDITIONS &amp; SENSITIVITIES (OPTIONAL)
                </label>

                {/* Live Search Input */}
                <div className="relative">
                  <div className="flex items-center bg-[#181818] border border-[rgba(242,240,235,0.2)] focus-within:border-ink-primary px-2.5">
                    <Search className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                    <input
                      type="text"
                      value={medQuery}
                      onChange={(e) => setMedQuery(e.target.value)}
                      placeholder="Search any condition (e.g. Diabetes, Vertigo, COPD) or type your own..."
                      className="w-full bg-transparent p-2 text-ink-primary font-sans text-[13px] focus:outline-none"
                    />
                    {isSearchingMed && (
                      <span className="text-[11px] text-ink-muted shrink-0">SEARCHING...</span>
                    )}
                  </div>

                  {medQuery.trim().length > 0 && (
                    <div data-lenis-prevent className="mt-1 bg-[#141414] border border-[rgba(242,240,235,0.22)] max-h-48 overflow-y-auto overscroll-contain divide-y divide-[rgba(242,240,235,0.06)]">
                      {medResults.map(item => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleAddMedicalItem(item)}
                          className="w-full text-left px-3 py-2 hover:bg-[#1E1E1E] flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-[13px] text-ink-primary font-semibold truncate">{item.name}</div>
                            <div className="text-[11px] text-ink-muted truncate">
                              {item.subcategory ? `${item.subcategory} · ` : ''}{item.route_advisory}
                            </div>
                          </div>
                          <span className="px-2 py-0.5 bg-[#222222] border border-[rgba(242,240,235,0.16)] text-[11px] text-ink-primary shrink-0">
                            + ADD
                          </span>
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={handleClassifyCustomMedical}
                        disabled={isClassifyingMed}
                        className="w-full text-left px-3 py-2 bg-[#181818] hover:bg-[#222222] text-[12px] text-semantic-nominal flex items-center justify-between cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5">
                          <Plus className="w-3 h-3" />
                          <span>
                            {isClassifyingMed
                              ? `Adding "${medQuery.trim()}"...`
                              : `Add "${medQuery.trim()}" to health notes`}
                          </span>
                        </span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Quick-Pick Everyday Health Conditions */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {MEDICAL_FLAG_OPTIONS.map(flag => {
                    const isChecked = medicalFlags.includes(flag);
                    return (
                      <button
                        key={flag}
                        type="button"
                        onClick={() => toggleMedicalFlag(flag)}
                        className={`p-2 border text-left transition-colors flex items-center justify-between ${
                          isChecked
                            ? 'border-semantic-hazard bg-[#261515] text-semantic-hazard font-bold'
                            : 'border-[rgba(242,240,235,0.1)] bg-[#161616] text-ink-secondary hover:border-ink-secondary'
                        }`}
                      >
                        <span className="text-[12px]">{flag}</span>
                        {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                      </button>
                    );
                  })}
                </div>

                {/* Selected Search / Custom Conditions */}
                {medicalFlags.filter(f => !MEDICAL_FLAG_OPTIONS.includes(f)).length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {medicalFlags
                      .filter(f => !MEDICAL_FLAG_OPTIONS.includes(f))
                      .map(flag => {
                        const meta = medicalDetails.find(d => d.name === flag);
                        return (
                          <button
                            key={flag}
                            type="button"
                            onClick={() => {
                              setMedicalFlags(prev => prev.filter(x => x !== flag));
                              setMedicalDetails(prev => prev.filter(d => d.name !== flag));
                            }}
                            className="px-2 py-1 bg-[#261515] border border-semantic-hazard text-semantic-hazard text-[11px] flex items-center gap-1.5 cursor-pointer"
                            title={meta?.route_advisory || 'Click to remove'}
                          >
                            <span>{flag}</span>
                            {meta && (
                              <span className="text-[11px] opacity-80">
                                ({meta.c_card}/{meta.c_resp}/{meta.c_mob})
                              </span>
                            )}
                            <X className="w-2.5 h-2.5" />
                          </button>
                        );
                      })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Step 2: Dietary Preferences, Allergies & Fitness Goals */}
          {step === 2 && (
            <div data-lenis-prevent className="p-6 space-y-5 overflow-y-auto overscroll-contain max-h-[60vh]">
              <div className="space-y-3">
                <label className="block text-[11px] text-ink-muted uppercase tracking-widest">
                  DIETARY PREFERENCES, ALLERGIES &amp; FITNESS GOALS
                </label>

                <div className="relative">
                  <div className="flex items-center bg-[#181818] border border-[rgba(242,240,235,0.2)] focus-within:border-ink-primary px-2.5">
                    <Search className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                    <input
                      type="text"
                      value={dietQuery}
                      onChange={(e) => setDietQuery(e.target.value)}
                      placeholder="Search any allergy, diet or fitness goal (e.g. Sesame, Dairy-Free, Paleo)..."
                      className="w-full bg-transparent p-2 text-ink-primary font-sans text-[13px] focus:outline-none"
                    />
                    {isSearchingDiet && (
                      <span className="text-[11px] text-ink-muted shrink-0">SEARCHING...</span>
                    )}
                  </div>

                  {dietQuery.trim().length > 0 && (
                    <div data-lenis-prevent className="mt-1 bg-[#141414] border border-[rgba(242,240,235,0.22)] max-h-48 overflow-y-auto overscroll-contain divide-y divide-[rgba(242,240,235,0.06)]">
                      {dietResults.map(item => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleAddDietaryItem(item)}
                          className="w-full text-left px-3 py-2 hover:bg-[#1E1E1E] flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-[13px] text-ink-primary font-semibold truncate">{item.name}</div>
                            <div className="text-[11px] text-ink-muted truncate">
                              {item.subcategory ? `${item.subcategory} · ` : ''}{(item.dietary_keywords || []).slice(0, 5).join(', ')}
                            </div>
                          </div>
                          <span className="px-2 py-0.5 bg-[#222222] border border-[rgba(242,240,235,0.16)] text-[11px] text-ink-primary shrink-0">
                            + ADD
                          </span>
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={handleClassifyCustomDietary}
                        disabled={isClassifyingDiet}
                        className="w-full text-left px-3 py-2 bg-[#181818] hover:bg-[#222222] text-[12px] text-semantic-nominal flex items-center justify-between cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5">
                          <Plus className="w-3 h-3" />
                          <span>
                            {isClassifyingDiet
                              ? `Adding "${dietQuery.trim()}"...`
                              : `Add "${dietQuery.trim()}"`}
                          </span>
                        </span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {DIETARY_ALLERGY_OPTIONS.map(tag => {
                    const isSelected = dietaryTags.includes(tag);
                    const isAllergy = tag.includes('Allergy') || tag === 'Gluten-Free' || tag === 'Lactose-Free';
                    const isFitness =
                      tag.includes('Weight Loss') ||
                      tag.includes('Keto') ||
                      tag.includes('Protein') ||
                      tag.includes('Sugar') ||
                      tag.includes('Sodium');
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleDietaryTag(tag)}
                        className={`p-2.5 border text-left transition-colors flex items-center justify-between gap-1.5 cursor-pointer ${
                          isSelected
                            ? isAllergy
                              ? 'border-semantic-hazard bg-[#261515] text-semantic-hazard font-bold'
                              : isFitness
                              ? 'border-semantic-nominal bg-semantic-nominal/15 text-semantic-nominal font-bold'
                              : 'border-ink-primary bg-[#202020] text-ink-primary font-bold'
                            : 'border-[rgba(242,240,235,0.1)] bg-[#161616] text-ink-secondary hover:border-ink-secondary'
                        }`}
                      >
                        <span className="text-[12px] leading-tight">{tag}</span>
                        {isSelected && <Check className="w-3 h-3 stroke-[3] shrink-0" />}
                      </button>
                    );
                  })}
                </div>

                {/* Selected Search / Custom Dietary Tags */}
                {dietaryTags.filter(t => !DIETARY_ALLERGY_OPTIONS.includes(t)).length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {dietaryTags
                      .filter(t => !DIETARY_ALLERGY_OPTIONS.includes(t))
                      .map(tag => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => setDietaryTags(prev => prev.filter(x => x !== tag))}
                          className="px-2 py-1 bg-[#261515] border border-semantic-hazard text-semantic-hazard text-[11px] flex items-center gap-1.5 cursor-pointer"
                        >
                          <span>{tag}</span>
                          <X className="w-2.5 h-2.5" />
                        </button>
                      ))}
                  </div>
                )}
              </div>

              {/* Friendly Allergen Notice */}
              {hasAllergiesSelected && (
                <div className="p-3 bg-[#241616] border border-semantic-hazard/50 text-semantic-hazard text-[11px] flex items-start space-x-2.5">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold">ALLERGY &amp; DIETARY FILTER ACTIVE:</span> Restaurant suggestions and menu scans will highlight matching ingredients automatically for your group.
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Step 3: Landscape, Crowd Tolerance & Pacing */}
          {step === 3 && (
            <div data-lenis-prevent className="p-6 space-y-5 overflow-y-auto overscroll-contain max-h-[60vh]">
              <div>
                <label className="block text-[11px] text-ink-muted uppercase tracking-widest mb-2">
                  PREFERRED LANDSCAPE & HERITAGE TERRAIN
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {LANDSCAPE_OPTIONS.map(opt => {
                    const isSelected = landscapePreferences.includes(opt);
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => toggleLandscape(opt)}
                        className={`p-2 border text-left transition-colors flex items-center justify-between ${
                          isSelected
                            ? 'border-ink-primary bg-[#202020] text-ink-primary font-bold'
                            : 'border-[rgba(242,240,235,0.1)] bg-[#161616] text-ink-secondary hover:border-ink-secondary'
                        }`}
                      >
                        <span className="text-[12px]">{opt}</span>
                        {isSelected && <Check className="w-3 h-3" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Crowd Tolerance Slider */}
              <div className="space-y-1.5 p-3 bg-[#161616] border border-[rgba(242,240,235,0.1)]">
                <div className="flex justify-between text-[11px]">
                  <span className="text-ink-muted uppercase">CROWD TOLERANCE</span>
                  <span className="text-ink-primary font-bold">{crowdTolerance}</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(['Low / Solitary', 'Moderate / Standard', 'High / Festive'] as const).map(c => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setCrowdTolerance(c)}
                      className={`py-1.5 text-center border text-[11px] ${
                        crowdTolerance === c
                          ? 'border-ink-primary bg-[#222222] text-ink-primary font-bold'
                          : 'border-[rgba(242,240,235,0.08)] bg-[#121212] text-ink-secondary'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>

              {/* Pacing Preference Slider */}
              <div className="space-y-1.5 p-3 bg-[#161616] border border-[rgba(242,240,235,0.1)]">
                <div className="flex justify-between text-[11px]">
                  <span className="text-ink-muted uppercase">PACING & EXERTION PREFERENCE</span>
                  <span className="text-ink-primary font-bold">{pacingPreference}</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(['Slow & Restful', 'Balanced', 'High Exertion'] as const).map(p => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPacingPreference(p)}
                      className={`py-1.5 text-center border text-[11px] ${
                        pacingPreference === p
                          ? 'border-ink-primary bg-[#222222] text-ink-primary font-bold'
                          : 'border-[rgba(242,240,235,0.08)] bg-[#121212] text-ink-secondary'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Step 4: Emergency Contacts, Insurance & Google Health Pairing */}
          {step === 4 && (
            <div data-lenis-prevent className="p-6 space-y-4 overflow-y-auto overscroll-contain max-h-[60vh]">
              {/* Emergency Contact */}
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-[11px] text-ink-muted uppercase tracking-widest mb-1">
                    EMERGENCY CONTACT NAME
                  </label>
                  <input
                    type="text"
                    value={emergencyName}
                    onChange={(e) => setEmergencyName(e.target.value)}
                    placeholder="e.g. Ramesh Rao"
                    className="w-full bg-[#181818] border border-[rgba(242,240,235,0.15)] p-1.5 text-ink-primary focus:border-ink-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-ink-muted uppercase tracking-widest mb-1">
                    RELATION
                  </label>
                  <input
                    type="text"
                    value={emergencyRelation}
                    onChange={(e) => setEmergencyRelation(e.target.value)}
                    placeholder="e.g. Father"
                    className="w-full bg-[#181818] border border-[rgba(242,240,235,0.15)] p-1.5 text-ink-primary focus:border-ink-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-ink-muted uppercase tracking-widest mb-1">
                    EMERGENCY CONTACT PHONE
                  </label>
                  <input
                    type="text"
                    value={emergencyPhone}
                    onChange={(e) => setEmergencyPhone(e.target.value)}
                    placeholder="+91 98450 11234"
                    className="w-full bg-[#181818] border border-[rgba(242,240,235,0.15)] p-1.5 text-ink-primary font-mono focus:border-ink-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-ink-muted uppercase tracking-widest mb-1">
                    TRAVEL INSURANCE POLICY ID
                  </label>
                  <input
                    type="text"
                    value={insuranceId}
                    onChange={(e) => setInsuranceId(e.target.value)}
                    placeholder="POL-ICICI-2026-8891A"
                    className="w-full bg-[#181818] border border-[rgba(242,240,235,0.15)] p-1.5 text-ink-primary font-mono focus:border-ink-primary focus:outline-none"
                  />
                </div>
              </div>

              {/* Web Bluetooth Wearable Fitband Pairing Section */}
              <div className="p-4 bg-[#161616] border border-ink-primary/30 mt-3">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center space-x-2">
                    <Watch className="w-4 h-4 text-ink-primary" />
                    <span className="font-semibold text-ink-primary">
                      SMARTWATCH / HEART RATE SENSOR (OPTIONAL)
                    </span>
                  </div>
                  {wearableStatus === 'BLE_CONNECTED' ? (
                    <span className="px-2 py-0.5 bg-semantic-nominal/20 border border-semantic-nominal text-semantic-nominal text-[11px] font-bold flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3" /> CONNECTED
                    </span>
                  ) : wearableStatus === 'BLE_LOCKED' ? (
                    <span className="px-2 py-0.5 bg-amber-950/60 border border-amber-500/60 text-amber-300 text-[11px] font-bold">
                      CONNECTED ({bleDeviceName})
                    </span>
                  ) : wearableStatus === 'SIMULATED' ? (
                    <span className="px-2 py-0.5 bg-amber-950/60 border border-amber-500/60 text-amber-300 text-[11px] font-bold">
                      DEMO HEART RATE MODE
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 bg-[#252525] border border-[rgba(242,240,235,0.2)] text-ink-muted text-[11px]">
                      NOT PAIRED
                    </span>
                  )}
                </div>

                <p className="text-[12px] text-ink-secondary mb-3 leading-relaxed">
                  Pair a Bluetooth heart-rate band or smartwatch for live pacing suggestions, or leave unpaired and continue normally.
                </p>

                {bleDiag?.reason && (
                  <div className="mb-3 p-2.5 border border-amber-500/40 bg-amber-500/10 text-amber-400 text-[13px] leading-relaxed">
                    [ WEB BLUETOOTH DIAGNOSTIC: {bleDiag.reason} ]
                  </div>
                )}

                {pairingError && (
                  <div className="mb-3 p-2.5 border border-semantic-hazard/50 bg-[#261414] text-semantic-hazard text-[13px] leading-relaxed">
                    [ BLE NOTICE: {pairingError} ]
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const devicePromise = requestBleDevicePromise(false);
                        void handlePairFitband(devicePromise);
                      }}
                      disabled={isPairingSim}
                      className="mono-hud-btn px-3 py-1.5 bg-[#222222] border border-ink-primary text-ink-primary hover:bg-ink-primary hover:text-canvas transition-colors duration-150 flex items-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <Activity className={`w-3.5 h-3.5 ${isPairingSim ? 'animate-spin' : ''}`} />
                      <span>
                        {isPairingSim
                          ? 'PAIRING BLE DEVICE...'
                          : '[ PAIR HEALTH DEVICE ]'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const devicePromise = requestBleDevicePromise(true);
                        void handlePairFitband(devicePromise);
                      }}
                      disabled={isPairingSim}
                      className="text-[11px] font-mono underline text-ink-secondary hover:text-ink-primary cursor-pointer"
                    >
                      [ SCAN ALL NEARBY BLE ]
                    </button>

                    <button
                      type="button"
                      onClick={handleToggleSimulator}
                      className={`mono-hud-btn px-3 py-1.5 border text-[11px] transition-colors duration-150 cursor-pointer ${
                        wearableStatus === 'SIMULATED'
                          ? 'bg-amber-950/60 border-amber-400 text-amber-200'
                          : 'bg-[#1a1a1a] border-[rgba(242,240,235,0.2)] text-ink-secondary hover:text-ink-primary'
                      }`}
                    >
                      {wearableStatus === 'SIMULATED'
                        ? '[ DISABLE SIMULATOR ]'
                        : '[ USE MANUAL / DEMO SIMULATOR ]'}
                    </button>
                  </div>

                  {bleDeviceName && wearableStatus === 'BLE_CONNECTED' && (
                    <span className="font-mono text-[11px] text-semantic-nominal">
                      DEVICE: {bleDeviceName}
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Footer Navigation */}
          <div className="p-4 border-t border-[rgba(242,240,235,0.12)] bg-[#151515] flex items-center justify-between">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep(prev => prev - 1)}
                className="mono-hud-btn px-3 py-1.5 bg-[#202020] border border-[rgba(242,240,235,0.2)] text-ink-secondary hover:text-ink-primary"
              >
                [← BACK]
              </button>
            ) : <div />}

            <div className="flex items-center space-x-3">
              {step < 4 ? (
                <button
                  type="button"
                  onClick={() => {
                    if (step === 1 && !validateStep1()) return;
                    setStep(prev => prev + 1);
                  }}
                  className="mono-hud-btn px-4 py-1.5 bg-ink-primary text-canvas font-bold hover:bg-white flex items-center gap-1.5 cursor-pointer"
                >
                  <span>CONTINUE</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void handleSave()}
                  className="mono-hud-btn px-5 py-1.5 bg-ink-primary text-canvas font-bold hover:bg-white flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{isSubmitting ? 'Saving profile...' : 'Save Profile'}</span>
                </button>
              )}
            </div>
          </div>
          </>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
