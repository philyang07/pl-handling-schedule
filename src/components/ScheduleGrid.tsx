'use client';

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { WheelPicker, WheelPickerWrapper } from './wheel-picker';

interface ScheduleRow {
  id: number;
  weight: string;
  time: string;
  rest: string;
}

interface Lifter {
  id: string;
  name: string;
  rows: ScheduleRow[];
}

export default function ScheduleGrid() {
  const [lifters, setLifters] = useState<Lifter[]>([
    {
      id: '1',
      name: 'Lifter 1',
      rows: [{ id: 1, weight: '', time: '', rest: '' }]
    }
  ]);
  const [currentLifterId, setCurrentLifterId] = useState('1');
  const [currentTotalSeconds, setCurrentTotalSeconds] = useState(0);
  
  // Get current lifter's data
  const currentLifter = lifters.find(l => l.id === currentLifterId) || lifters[0];
  const rows = currentLifter.rows;
  
  // Update rows for current lifter
  const setRows = (newRows: ScheduleRow[] | ((prev: ScheduleRow[]) => ScheduleRow[])) => {
    setLifters(prev => prev.map(lifter => 
      lifter.id === currentLifterId 
        ? { ...lifter, rows: typeof newRows === 'function' ? newRows(lifter.rows) : newRows }
        : lifter
    ));
  };
  const [modalOpen, setModalOpen] = useState(false);
  const [modalRowIndex, setModalRowIndex] = useState<number | null>(null);
  const [modalRestValue, setModalRestValue] = useState('8');
  const [timeModalOpen, setTimeModalOpen] = useState(false);
  const [selectedHour, setSelectedHour] = useState('3');
  const [selectedMinute, setSelectedMinute] = useState('0');
  const [selectedPeriod, setSelectedPeriod] = useState('PM');
  const [swipeStartX, setSwipeStartX] = useState(0);
  const [draggingRowId, setDraggingRowId] = useState<number | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [soundPlayed, setSoundPlayed] = useState<Set<number>>(new Set());
  const [lastTap, setLastTap] = useState<{ time: number; lifterId: string } | null>(null);
  const [editingLifterId, setEditingLifterId] = useState<string | null>(null);
  const [showCombinedView, setShowCombinedView] = useState(false);
  const [deleteModalLifterId, setDeleteModalLifterId] = useState<string | null>(null);
  const [longPressTimer, setLongPressTimer] = useState<NodeJS.Timeout | null>(null);

  const rowRefs = useRef<{ [key: number]: HTMLDivElement | null }>({});

  // Load lifters from localStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem('powerlifting-lifters');
    if (saved) {
      try {
        const data = JSON.parse(saved);
        setLifters(data.lifters);
        setCurrentLifterId(data.currentLifterId);
      } catch (error) {
        console.error('Error loading saved data:', error);
      }
    }
  }, []);

  // Save lifters to localStorage whenever they change
  useEffect(() => {
    localStorage.setItem('powerlifting-lifters', JSON.stringify({
      lifters,
      currentLifterId
    }));
  }, [lifters, currentLifterId]);

  useEffect(() => {
    const update = () => {
      const now = new Date();
      const totalSeconds = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
      setCurrentTotalSeconds(totalSeconds);
      setCurrentTime(now);
    };
    update();
    const id = setInterval(update, 1000); // Update every second
    return () => clearInterval(id);
  }, []);

  // Check for 1-minute warnings and play sound
  useEffect(() => {
    if (!soundEnabled) return;
    
    rows.forEach((row) => {
      if (!row.time) return;
      
      // Parse the row time
      const timeMinutes = parseTimeToMinutes(row.time);
      
      // Get current time in minutes
      const currentMinutes = currentTime.getHours() * 60 + currentTime.getMinutes();
      
      // Calculate time difference in minutes
      const timeDiff = timeMinutes - currentMinutes;
      
      // If exactly 1 minute remaining and we haven't played sound for this row yet
      if (timeDiff === 1 && !soundPlayed.has(row.id)) {
        playNotificationSound();
        setSoundPlayed(prev => new Set(prev).add(row.id));
      }
      
      // Reset sound played if time has passed OR if time is more than 1 minute away
      // This allows the alarm to play again if you adjust the time back up
      if ((timeDiff < 0 || timeDiff > 1) && soundPlayed.has(row.id)) {
        setSoundPlayed(prev => {
          const newSet = new Set(prev);
          newSet.delete(row.id);
          return newSet;
        });
      }
    });
  }, [currentTime, rows, soundEnabled, soundPlayed]);

  // Play notification sound using Web Audio API - looping alarm for 5 seconds
  const playNotificationSound = () => {
    try {
      const audioContext = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      
      // Create a single beep
      const playBeep = (startTime: number, frequency: number) => {
        const oscillator = audioContext.createOscillator();
        const gainNode = audioContext.createGain();
        
        oscillator.connect(gainNode);
        gainNode.connect(audioContext.destination);
        
        oscillator.frequency.value = frequency;
        oscillator.type = 'square'; // Square wave for more harsh/urgent sound
        
        gainNode.gain.setValueAtTime(0.5, startTime); // Louder volume
        gainNode.gain.exponentialRampToValueAtTime(0.01, startTime + 0.15);
        
        oscillator.start(startTime);
        oscillator.stop(startTime + 0.15);
      };
      
      // Loop the beep pattern for 5 seconds
      const now = audioContext.currentTime;
      const duration = 5; // 5 seconds
      const beepPattern = 0.6; // Each pattern takes 0.6 seconds (3 beeps)
      const numPatterns = Math.ceil(duration / beepPattern);
      
      for (let i = 0; i < numPatterns; i++) {
        const patternStart = now + (i * beepPattern);
        playBeep(patternStart, 1000); // High pitch
        playBeep(patternStart + 0.2, 800); // Medium pitch
        playBeep(patternStart + 0.4, 1000); // High pitch again
      }
      
    } catch (error) {
      console.error('Error playing sound:', error);
    }
  };

  // Modal functions
  const openRestModal = (rowIndex: number) => {
    setModalRowIndex(rowIndex);
    setModalRestValue((parseInt(rows[rowIndex].rest) || 8).toString());
    setModalOpen(true);
  };

  const closeRestModal = () => {
    if (modalRowIndex !== null) {
      const numValue = parseInt(modalRestValue);
      handleInputChange(modalRowIndex, 'rest', numValue === 0 ? '' : modalRestValue);
    }
    setModalOpen(false);
    setModalRowIndex(null);
  };

  const handleModalRestChange = (value: string) => {
    setModalRestValue(value);
    if (modalRowIndex !== null) {
      const numValue = parseInt(value);
      // If value is 0, clear the field; otherwise set the value
      handleInputChange(modalRowIndex, 'rest', numValue === 0 ? '' : value);
    }
  };

  // Time modal functions
  const openTimeModal = () => {
    const currentTime = rows[0].time || '';
    if (currentTime) {
      // Parse existing time
      const time = currentTime.toLowerCase().replace(/\s/g, '');
      const isPM = time.includes('pm');
      const timeParts = time.replace(/[apm]/g, '').split(':');
      if (timeParts.length === 2) {
        const hour = parseInt(timeParts[0]);
        const minute = parseInt(timeParts[1]);
        
        setSelectedHour(hour.toString());
        setSelectedMinute(minute.toString());
        setSelectedPeriod(isPM ? 'PM' : 'AM');
      }
    } else {
      // Default to current time
      const now = new Date();
      let hour = now.getHours();
      const minute = now.getMinutes();
      const isPM = hour >= 12;
      
      // Convert to 12-hour format
      if (hour === 0) {
        hour = 12;
      } else if (hour > 12) {
        hour = hour - 12;
      }
      
      setSelectedHour(hour.toString());
      setSelectedMinute(minute.toString());
      setSelectedPeriod(isPM ? 'PM' : 'AM');
    }
    setTimeModalOpen(true);
  };

  const closeTimeModal = () => {
    updateTimeFromWheelPicker();
    setTimeModalOpen(false);
  };

  const updateTimeFromWheelPicker = (newHour?: string, newMinute?: string, newPeriod?: string) => {
    const hour = newHour ?? selectedHour;
    const minute = newMinute ?? selectedMinute;
    const period = newPeriod ?? selectedPeriod;
    
    const parsedHour = parseInt(hour);
    const parsedMinute = parseInt(minute);
    const minuteStr = parsedMinute.toString().padStart(2, '0');
    const timeString = `${parsedHour}:${minuteStr}${period}`;
    handleInputChange(0, 'time', timeString);
  };

  // Generate options for wheel pickers
  const hourOptions = Array.from({ length: 12 }, (_, i) => ({
    value: (i + 1).toString(),
    label: (i + 1).toString()
  }));

  const minuteOptions = Array.from({ length: 60 }, (_, i) => ({
    value: i.toString(),
    label: i.toString().padStart(2, '0')
  }));

  const periodOptions = [
    { value: 'AM', label: 'AM' },
    { value: 'PM', label: 'PM' }
  ];

  // Generate options for rest minute wheel picker (0-15)
  const restMinuteOptions = Array.from({ length: 16 }, (_, i) => ({
    value: i.toString(),
    label: i === 0 ? 'No rest' : `${i} min${i > 1 ? 's' : ''}`
  }));

  // Function to parse time string (e.g., "3:00pm") to minutes
  const parseTimeToMinutes = (timeStr: string): number => {
    if (!timeStr) return 0;
    
    const time = timeStr.toLowerCase().replace(/\s/g, '');
    const isPM = time.includes('pm') && !time.includes('12');
    const isAM = time.includes('am') && time.includes('12');
    
    const [hours, minutes] = time.replace(/[apm]/g, '').split(':').map(Number);
    
    let adjustedHours = hours;
    if (isPM && hours !== 12) adjustedHours += 12;
    if (isAM && hours === 12) adjustedHours = 0;
    
    return adjustedHours * 60 + minutes;
  };

  // Function to convert minutes back to time string
  const minutesToTimeString = (minutes: number): string => {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    
    let displayHours = hours;
    let period = 'AM';
    
    if (hours === 0) {
      displayHours = 12;
    } else if (hours === 12) {
      period = 'PM';
    } else if (hours > 12) {
      displayHours = hours - 12;
      period = 'PM';
    }
    
    return `${displayHours}:${mins.toString().padStart(2, '0')}${period}`;
  };

  // Calculate time for subsequent rows
  const calculateTime = useCallback((rowIndex: number): string => {
    if (rowIndex === 0) return rows[rowIndex].time;
    
    const previousRow = rows[rowIndex - 1];
    if (!previousRow.time || !previousRow.rest) return '';
    
    const prevTimeMinutes = parseTimeToMinutes(previousRow.time);
    const restMinutes = parseInt(previousRow.rest) || 0;
    const newTimeMinutes = prevTimeMinutes - restMinutes;
    
    return minutesToTimeString(newTimeMinutes);
  }, [rows]);

  // Calculate time for a specific row given a set of rows
  const calculateTimeForRow = useCallback((rowIndex: number, rowsToUse: ScheduleRow[]): string => {
    if (rowIndex === 0) return rowsToUse[rowIndex].time;
    
    const previousRow = rowsToUse[rowIndex - 1];
    if (!previousRow.time || !previousRow.rest) return '';
    
    const prevTimeMinutes = parseTimeToMinutes(previousRow.time);
    const restMinutes = parseInt(previousRow.rest) || 0;
    const newTimeMinutes = prevTimeMinutes - restMinutes;
    
    return minutesToTimeString(newTimeMinutes);
  }, []);

  const handleInputChange = (rowIndex: number, field: keyof Omit<ScheduleRow, 'id'>, value: string) => {
    setRows(prevRows => {
      const newRows = [...prevRows];
      newRows[rowIndex] = { ...newRows[rowIndex], [field]: value };
      
      // If rest time is changed, recalculate all subsequent rows
      if (field === 'rest') {
        // Recalculate times for all rows after the current one
        for (let i = rowIndex + 1; i < newRows.length; i++) {
          newRows[i].time = calculateTimeForRow(i, newRows);
        }
      }
      
      // If time in first row is changed, recalculate all subsequent rows
      if (field === 'time' && rowIndex === 0) {
        for (let i = 1; i < newRows.length; i++) {
          newRows[i].time = calculateTimeForRow(i, newRows);
        }
      }
      
      // Calculate time for the current row if it's not the first row and weight or rest changed
      if (rowIndex > 0 && (field === 'weight' || field === 'rest')) {
        newRows[rowIndex].time = calculateTimeForRow(rowIndex, newRows);
      }
      
      return newRows;
    });
  };

  // Check if we should show the next row
  const shouldShowNextRow = useCallback((rowIndex: number): boolean => {
    if (rowIndex === 0) {
      return rows[0].weight !== '' && rows[0].time !== '' && rows[0].rest !== '';
    }
    
    const currentRow = rows[rowIndex];
    return currentRow.weight !== '' && currentRow.rest !== '';
  }, [rows]);

  // Add new row when conditions are met
  useEffect(() => {
    const lastRowIndex = rows.length - 1;
    if (shouldShowNextRow(lastRowIndex) && rows.length < 50) { // Allow up to 50 rows
      const maxId = rows.length > 0 ? Math.max(...rows.map(r => r.id)) : 0;
      const newRow: ScheduleRow = {
        id: maxId + 1,
        weight: '',
        time: calculateTime(rows.length),
        rest: ''
      };
      setRows(prevRows => [...prevRows, newRow]);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, shouldShowNextRow, calculateTime]);

  // Compute next lift
  const nextLift = useMemo(() => {
    let nextLiftSeconds = Infinity;
    let nextWeight = '';
    rows.forEach((row) => {
      if (row.weight && row.time) {
        const liftMinutes = parseTimeToMinutes(row.time);
        const liftSeconds = liftMinutes * 60; // Assuming lift at :00 seconds
        if (liftSeconds > currentTotalSeconds && liftSeconds < nextLiftSeconds) {
          nextLiftSeconds = liftSeconds;
          nextWeight = row.weight;
        }
      }
    });
    if (nextLiftSeconds === Infinity) return null;
    const remainingSeconds = nextLiftSeconds - currentTotalSeconds;
    const minutes = Math.floor(remainingSeconds / 60);
    const seconds = remainingSeconds % 60;
    return { minutes, seconds, weight: nextWeight };
  }, [rows, currentTotalSeconds]);

  // Drag handlers for touch
  const handleTouchStart = useCallback((e: React.TouchEvent<HTMLDivElement>, rowId: number) => {
    setSwipeStartX(e.touches[0].clientX);
    setDraggingRowId(rowId);
  }, []);

  const handleTouchMove = useCallback((e: React.TouchEvent<HTMLDivElement>, rowId: number) => {
    if (draggingRowId !== rowId) return;

    const currentX = e.touches[0].clientX;
    const deltaX = currentX - swipeStartX;
    const rowEl = rowRefs.current[rowId];
    if (rowEl && deltaX < 0) {
      rowEl.style.transform = `translateX(${deltaX}px)`;
      rowEl.style.transition = 'none';
    }
  }, [draggingRowId, swipeStartX]);

  const handleTouchEnd = useCallback((e: React.TouchEvent<HTMLDivElement>, rowId: number) => {
    if (draggingRowId !== rowId) return;

    const endX = e.changedTouches[0].clientX;
    const deltaX = endX - swipeStartX;
    const rowEl = rowRefs.current[rowId];

    if (rowEl) {
      rowEl.style.transition = 'transform 0.2s ease-out';
      if (deltaX < -100) {
        // Swipe left to delete
        rowEl.style.transform = `translateX(-100%)`;
        setTimeout(() => {
          setRows(prevRows => {
            const rowIndex = prevRows.findIndex(r => r.id === rowId);
            if (rowIndex === -1 || rowIndex === 0) return prevRows; // Don't delete first attempt row
            const newRows = prevRows.filter(r => r.id !== rowId);
            // Recalculate times for rows after the deleted index
            for (let i = rowIndex; i < newRows.length; i++) {
              newRows[i].time = calculateTimeForRow(i, newRows);
            }
            return newRows;
          });
          delete rowRefs.current[rowId];
        }, 200);
      } else {
        // Reset to original position
        rowEl.style.transform = 'translateX(0)';
      }
    }

    setDraggingRowId(null);
    setSwipeStartX(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draggingRowId, swipeStartX, calculateTimeForRow]);

  const touchHandlers = (index: number, rowId: number) => {
    if (index === 0) return {}; // Only disable swipe for first row
    return {
      onTouchStart: (e: React.TouchEvent<HTMLDivElement>) => handleTouchStart(e, rowId),
      onTouchMove: (e: React.TouchEvent<HTMLDivElement>) => handleTouchMove(e, rowId),
      onTouchEnd: (e: React.TouchEvent<HTMLDivElement>) => handleTouchEnd(e, rowId),
      onTouchCancel: (e: React.TouchEvent<HTMLDivElement>) => handleTouchEnd(e, rowId),
    };
  };

  const currentTimeDisplay = `${parseInt(selectedHour)}:${parseInt(selectedMinute).toString().padStart(2, '0')}${selectedPeriod}`;

  // Generate consistent colors for lifters
  const lifterColors = [
    { bg: 'bg-blue-100', border: 'border-blue-400', text: 'text-blue-900' },
    { bg: 'bg-green-100', border: 'border-green-400', text: 'text-green-900' },
    { bg: 'bg-purple-100', border: 'border-purple-400', text: 'text-purple-900' },
    { bg: 'bg-orange-100', border: 'border-orange-400', text: 'text-orange-900' },
    { bg: 'bg-pink-100', border: 'border-pink-400', text: 'text-pink-900' },
    { bg: 'bg-yellow-100', border: 'border-yellow-400', text: 'text-yellow-900' },
    { bg: 'bg-red-100', border: 'border-red-400', text: 'text-red-900' },
    { bg: 'bg-indigo-100', border: 'border-indigo-400', text: 'text-indigo-900' },
  ];

  const getLifterColor = (lifterId: string) => {
    const index = lifters.findIndex(l => l.id === lifterId);
    return lifterColors[index % lifterColors.length];
  };

  // Create combined view data: all lifters' warmups sorted by time
  const combinedWarmups = useMemo(() => {
    const getLifterColor = (lifterId: string) => {
      const index = lifters.findIndex(l => l.id === lifterId);
      return lifterColors[index % lifterColors.length];
    };
    
    const allWarmups: Array<{ 
      lifter: Lifter; 
      row: ScheduleRow; 
      color: typeof lifterColors[0];
      rowIndex: number;
    }> = [];

    lifters.forEach(lifter => {
      lifter.rows.forEach((row, index) => {
        if (row.time && row.weight) {
          allWarmups.push({
            lifter,
            row,
            color: getLifterColor(lifter.id),
            rowIndex: index
          });
        }
      });
    });

    // Sort by time
    allWarmups.sort((a, b) => {
      const timeA = parseTimeToMinutes(a.row.time);
      const timeB = parseTimeToMinutes(b.row.time);
      return timeB - timeA; // Descending order (latest first)
    });

    return allWarmups;
  }, [lifters]);

  // Lifter management functions
  const addNewLifter = () => {
    const newId = Date.now().toString();
    const newLifter: Lifter = {
      id: newId,
      name: `Lifter ${lifters.length + 1}`,
      rows: [{ id: 1, weight: '', time: '', rest: '' }]
    };
    setLifters(prev => [...prev, newLifter]);
    setCurrentLifterId(newId);
  };

  const deleteLifter = (lifterId: string) => {
    if (lifters.length === 1) return; // Don't delete last lifter
    setLifters(prev => prev.filter(l => l.id !== lifterId));
    if (currentLifterId === lifterId) {
      setCurrentLifterId(lifters.find(l => l.id !== lifterId)?.id || lifters[0].id);
    }
  };

  const renameLifter = (lifterId: string, newName: string) => {
    setLifters(prev => prev.map(l => 
      l.id === lifterId ? { ...l, name: newName } : l
    ));
  };

  const handleLifterTap = (lifterId: string) => {
    const now = Date.now();
    const tapThreshold = 300; // 300ms for double tap
    
    if (lastTap && lastTap.lifterId === lifterId && (now - lastTap.time) < tapThreshold) {
      // Double tap detected - enter edit mode
      setEditingLifterId(lifterId);
      setLastTap(null);
    } else {
      // Single tap - switch lifter
      setCurrentLifterId(lifterId);
      setLastTap({ time: now, lifterId });
    }
  };

  const handleLifterPressStart = (lifterId: string) => {
    // Only allow delete if there are 2+ lifters
    if (lifters.length < 2) return;
    
    const timer = setTimeout(() => {
      setDeleteModalLifterId(lifterId);
      setLongPressTimer(null);
    }, 500); // 500ms long press
    
    setLongPressTimer(timer);
  };

  const handleLifterPressEnd = () => {
    if (longPressTimer) {
      clearTimeout(longPressTimer);
      setLongPressTimer(null);
    }
  };

  const confirmDeleteLifter = () => {
    if (deleteModalLifterId) {
      deleteLifter(deleteModalLifterId);
      setDeleteModalLifterId(null);
    }
  };

  const clearAllData = () => {
    if (confirm('Are you sure you want to clear all data? This cannot be undone.')) {
      // Reset to initial state
      const newId = Date.now().toString();
      setLifters([
        {
          id: newId,
          name: 'Lifter 1',
          rows: [{ id: 1, weight: '', time: '', rest: '' }]
        }
      ]);
      setCurrentLifterId(newId);
      setShowCombinedView(false);
      setSoundEnabled(false);
      localStorage.removeItem('powerlifting-lifters');
    }
  };

  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-6">
      <div className="bg-white rounded-lg shadow-lg p-4 sm:p-6">
        <h1 className="text-3xl font-bold text-gray-800 mb-2">Powerlifting Attempt Schedule</h1>
        <p className="text-gray-600 mb-4">Schedule your lifts leading up to your first attempt</p>
        
        {/* Lifter Selection */}
        <div className="mb-6 flex flex-wrap gap-2 items-center">
          {lifters.map(lifter => (
            <div key={lifter.id} className="relative group">
              {editingLifterId === lifter.id ? (
                <input
                  type="text"
                  value={lifter.name}
                  onChange={(e) => renameLifter(lifter.id, e.target.value)}
                  onBlur={() => setEditingLifterId(null)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      setEditingLifterId(null);
                    }
                  }}
                  autoFocus
                  className={`px-4 py-2 rounded-lg font-medium transition-colors outline-none ring-2 ring-blue-500 ${
                    currentLifterId === lifter.id
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-200 text-gray-700'
                  }`}
                  style={{ 
                    width: `${Math.max(lifter.name.length * 10, 80)}px`,
                    minWidth: '80px'
                  }}
                />
              ) : (
                <button
                  onClick={() => handleLifterTap(lifter.id)}
                  onMouseDown={() => handleLifterPressStart(lifter.id)}
                  onMouseUp={handleLifterPressEnd}
                  onMouseLeave={handleLifterPressEnd}
                  onTouchStart={() => handleLifterPressStart(lifter.id)}
                  onTouchEnd={handleLifterPressEnd}
                  onTouchCancel={handleLifterPressEnd}
                  className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                    currentLifterId === lifter.id
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                  }`}
                >
                  {lifter.name}
                </button>
              )}
              {lifters.length > 1 && (
                <button
                  onClick={() => deleteLifter(lifter.id)}
                  className="absolute -top-2 -right-2 w-6 h-6 bg-red-500 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center"
                  title="Delete lifter"
                >
                  ×
                </button>
              )}
            </div>
          ))}
          <button
            onClick={addNewLifter}
            className="px-4 py-2 rounded-lg font-medium bg-green-500 text-white hover:bg-green-600 transition-colors"
          >
            + Add Lifter
          </button>
          
          {/* Combined View Toggle */}
          {lifters.length > 1 && (
            <button
              onClick={() => setShowCombinedView(!showCombinedView)}
              className={`px-4 py-2 rounded-lg font-medium transition-colors ml-2 ${
                showCombinedView
                  ? 'bg-purple-600 text-white'
                  : 'bg-gray-300 text-gray-700 hover:bg-gray-400'
              }`}
            >
              {showCombinedView ? '📊 Combined' : '👤 Individual'}
            </button>
          )}
        </div>
        
        {nextLift && (
          <div className="text-center mb-4">
            <h2 className="text-2xl font-bold text-gray-800">
              {nextLift.minutes}m {nextLift.seconds}s to lift {nextLift.weight} kg
            </h2>
          </div>
        )}
        
        <div className={`grid ${showCombinedView ? 'grid-cols-4' : 'grid-cols-3'} gap-2 sm:gap-4 mb-4`}>
          {showCombinedView && (
            <div className="text-center font-semibold text-gray-700 bg-gray-100 py-3 rounded-lg text-sm sm:text-base">
              Lifter
            </div>
          )}
          <div className="text-center font-semibold text-gray-700 bg-gray-100 py-3 rounded-lg text-sm sm:text-base">
            Weight (kg)
          </div>
          <div className="text-center font-semibold text-gray-700 bg-gray-100 py-3 rounded-lg text-sm sm:text-base">
            Time
          </div>
          <div className="text-center font-semibold text-gray-700 bg-gray-100 py-3 rounded-lg text-sm sm:text-base">
            Rest (minutes)
          </div>
        </div>
        
        {/* Combined View */}
        {showCombinedView ? (
          <div className="space-y-2">
            {combinedWarmups.length === 0 ? (
              <div className="text-center text-gray-500 py-8">
                No warmups scheduled yet. Add times and weights to see them here.
              </div>
            ) : (
              combinedWarmups.map((warmup, idx) => (
                <div
                  key={`${warmup.lifter.id}-${warmup.row.id}-${idx}`}
                  className={`grid grid-cols-4 gap-2 sm:gap-4 p-3 rounded-lg border-2 ${warmup.color.bg} ${warmup.color.border}`}
                >
                  <div className={`font-semibold ${warmup.color.text}`}>
                    {warmup.lifter.name}
                  </div>
                  <div className="text-center font-medium text-gray-900">
                    {warmup.row.weight} kg
                  </div>
                  <div className="text-center font-medium text-gray-900">
                    {warmup.row.time}
                  </div>
                  <div className="text-center font-medium text-gray-900">
                    {warmup.row.rest ? `${warmup.row.rest} min` : '-'}
                  </div>
                </div>
              ))
            )}
          </div>
        ) : (
          /* Individual View */
          <>
            {rows.map((row, index) => (
          <div 
            key={row.id} 
            className="mb-4 relative"
          >
            {/* Row Label */}
            {index === 0 && (
              <div className="mb-2">
                <span className="text-sm font-medium text-gray-600">First Attempt</span>
              </div>
            )}
            {index === 1 && (
              <div className="mb-2">
                <span className="text-sm font-medium text-gray-600">Warmups</span>
              </div>
            )}
            
            {/* Input Fields */}
            <div 
              ref={(el) => { rowRefs.current[row.id] = el; }}
              className="grid grid-cols-3 gap-2 sm:gap-4"
              {...touchHandlers(index, row.id)}
            >
              <div>
                <input
                  type="text"
                  placeholder="--"
                  value={row.weight}
                  onChange={(e) => handleInputChange(index, 'weight', e.target.value)}
                  className="w-full px-4 py-4 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-center text-xl font-medium text-gray-900 placeholder:text-sm"
                  style={{ fontSize: '18px' }}
                  inputMode="text"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck="false"
                />
              </div>
              <div>
                <input
                  type="text"
                  placeholder="--"
                  value={row.time}
                  readOnly
                  onClick={index === 0 ? openTimeModal : undefined}
                  disabled={index > 0} // Disable time input for calculated rows
                  className={`w-full px-4 py-4 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-center text-xl font-medium text-gray-900 placeholder:text-sm ${
                    index > 0 ? 'bg-gray-100 cursor-not-allowed' : 'cursor-pointer bg-white hover:bg-gray-50'
                  }`}
                  style={{ fontSize: '18px' }}
                  autoComplete="off"
                />
              </div>
              <div>
                <input
                  type="text"
                  placeholder="--"
                  value={row.rest}
                  readOnly
                  onClick={() => openRestModal(index)}
                  className="w-full px-4 py-4 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-center text-xl font-medium text-gray-900 placeholder:text-sm cursor-pointer bg-white hover:bg-gray-50"
                  style={{ fontSize: '18px' }}
                />
              </div>
            </div>
          </div>
            ))}
          </>
        )}
        
        {/* Sound Toggle */}
        <div className="mt-6 flex items-center justify-center">
          <button
            onClick={() => setSoundEnabled(!soundEnabled)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-colors ${
              soundEnabled 
                ? 'bg-blue-600 text-white hover:bg-blue-700' 
                : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
            }`}
          >
            <svg 
              className="w-5 h-5" 
              fill="none" 
              stroke="currentColor" 
              viewBox="0 0 24 24"
            >
              {soundEnabled ? (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" />
              )}
            </svg>
            {soundEnabled ? '1-Min Alert: ON' : '1-Min Alert: OFF'}
          </button>
        </div>
        
        <div className="mt-8 p-4 bg-blue-50 rounded-lg">
          <h3 className="font-semibold text-blue-800 mb-2">Instructions:</h3>
          <ul className="text-blue-700 text-sm space-y-1">
            <li>• Fill in weight, time, and rest for your first attempt</li>
            <li>• Subsequent rows will appear automatically as you fill in values</li>
            <li>• Time for later attempts is calculated based on previous rest periods</li>
            <li>• Enter weight and rest time for each subsequent attempt</li>
            <li>• The process continues for as many attempts as you need</li>
          </ul>
        </div>
        
        {/* Clear All Button */}
        <div className="mt-8 flex justify-center">
          <button
            onClick={clearAllData}
            className="px-6 py-3 bg-red-500 text-white rounded-lg font-medium hover:bg-red-600 transition-colors flex items-center gap-2"
            title="Clear all data"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
            Clear All Data
          </button>
        </div>
      </div>

      {/* Delete Lifter Confirmation Modal */}
      {deleteModalLifterId && (
        <div className="fixed inset-0 flex items-center justify-center z-50 p-4" onClick={() => setDeleteModalLifterId(null)}>
          <div className="bg-white rounded-lg p-6 w-full max-w-sm shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="text-center mb-6">
              <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <svg className="w-8 h-8 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
              </div>
              <h3 className="text-xl font-semibold text-gray-800 mb-2">
                Delete Lifter?
              </h3>
              <p className="text-gray-600">
                Are you sure you want to delete <strong>{lifters.find(l => l.id === deleteModalLifterId)?.name}</strong>? This will remove all their warmup data.
              </p>
            </div>
            
            <div className="flex gap-3">
              <button
                onClick={() => setDeleteModalLifterId(null)}
                className="flex-1 px-4 py-3 border border-gray-300 rounded-lg text-gray-700 font-medium hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={confirmDeleteLifter}
                className="flex-1 px-4 py-3 bg-red-600 text-white rounded-lg font-medium hover:bg-red-700"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rest Time Modal */}
      {modalOpen && (
        <div className="fixed inset-0 flex items-center justify-center z-50 p-4" onClick={closeRestModal}>
          <div className="bg-white rounded-lg p-6 w-full max-w-md shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="text-center mb-6">
              <h3 className="text-xl font-semibold text-gray-800 mb-2">
                Set Rest Time
              </h3>
              <div className="text-3xl font-bold text-blue-600 mb-4">
                {modalRestValue === '0' ? 'No rest' : `${parseInt(modalRestValue)} minute${parseInt(modalRestValue) > 1 ? 's' : ''}`}
              </div>
            </div>
            
            <div className="flex justify-center items-center mb-6">
              <WheelPickerWrapper className="w-48">
                <WheelPicker
                  options={restMinuteOptions}
                  value={modalRestValue}
                  onValueChange={handleModalRestChange}
                />
              </WheelPickerWrapper>
            </div>
            
            <div className="text-center">
              <button
                onClick={closeRestModal}
                className="px-6 py-3 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Time Picker Modal */}
      {timeModalOpen && (
        <div className="fixed inset-0 flex items-center justify-center z-50 p-4" onClick={closeTimeModal}>
          <div className="bg-white rounded-lg p-6 w-full max-w-md shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="text-center mb-6">
              <h3 className="text-xl font-semibold text-gray-800 mb-2">
                Set First Attempt Time
              </h3>
              <div className="text-2xl font-bold text-blue-600 mb-4">
                {currentTimeDisplay}
              </div>
            </div>
            
            <div className="flex justify-center items-center mb-6">
              <WheelPickerWrapper className="flex gap-4">
                <WheelPicker
                  options={hourOptions}
                  value={selectedHour}
                  onValueChange={(value: string) => {
                    setSelectedHour(value);
                    updateTimeFromWheelPicker(value, selectedMinute, selectedPeriod);
                  }}
                />
                <div className="flex items-center text-2xl font-bold text-gray-400">
                  :
                </div>
                <WheelPicker
                  options={minuteOptions}
                  value={selectedMinute}
                  onValueChange={(value: string) => {
                    setSelectedMinute(value);
                    updateTimeFromWheelPicker(selectedHour, value, selectedPeriod);
                  }}
                />
                <WheelPicker
                  options={periodOptions}
                  value={selectedPeriod}
                  onValueChange={(value: string) => {
                    setSelectedPeriod(value);
                    updateTimeFromWheelPicker(selectedHour, selectedMinute, value);
                  }}
                />
              </WheelPickerWrapper>
            </div>
            
            <div className="text-center">
              <button
                onClick={closeTimeModal}
                className="px-6 py-3 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}