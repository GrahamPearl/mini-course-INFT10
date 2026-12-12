import React, { useState, useMemo } from 'react';
import {
  Cpu,
  Code2,
  Play,
  StepForward,
  StepBack,
  RotateCcw,
  AlertTriangle,
  CheckCircle2,
  Copy,
  Check,
  Eye,
  Sun,
  Moon,
  ArrowRight,
  Layers,
  Terminal,
  Sliders,
  Table as TableIcon,
  ShieldAlert,
  Sparkles,
  Info
} from 'lucide-react';

/**
 * Helper: Simulates Delphi's FloatToStrF(Value, Format, Precision, Digits)
 * Accurately models ZA CAPS locale (R 1 250.57) and US locale ($1,250.57),
 * including Precision (significant digits) vs Digits (decimal places) rules.
 */
function simulateDelphiFloatToStrF(rawVal, format, precision, digits, locale = 'ZA') {
  const num = Number(rawVal);
  if (!Number.isFinite(num)) {
    return {
      output: 'NAN',
      explanation: ['Input is not a valid finite floating-point number.']
    };
  }

  const isNegative = num < 0;
  const absNum = Math.abs(num);
  const currencySymbol = locale === 'ZA' ? 'R ' : '$';
  const thousandSep = locale === 'ZA' ? ' ' : ',';
  const decimalSep = '.';

  const explanation = [];

  // Helper to insert thousand separators into integer part
  const addThousands = (intStr) => {
    return intStr.replace(/\B(?=(\d{3})+(?!\d))/g, thousandSep);
  };

  // Helper to apply significant digit precision constraint (Delphi standard behavior)
  // In Delphi, if integer digits exceed Precision in fixed/number/currency, it falls back to scientific or truncates significance.
  const applySignificantPrecision = (val, prec) => {
    if (val === 0) return 0;
    const roundedToPrec = Number(val.toPrecision(prec));
    return roundedToPrec;
  };

  let formatted = '';

  if (format === 'ffGeneral') {
    // ffGeneral: Uses Precision for total significant digits, drops trailing zeros after decimal.
    // Digits parameter controls minimum exponent digits in scientific notation (ignored for standard numbers).
    const sigVal = absNum === 0 ? 0 : Number(absNum.toPrecision(precision));
    let str = sigVal.toString();

    // If scientific notation is triggered by very large/small numbers
    if (str.includes('e')) {
      const [mantissa, exp] = str.split('e');
      const expNum = parseInt(exp, 10);
      const expSign = expNum >= 0 ? '+' : '-';
      const expDigits = Math.abs(expNum).toString().padStart(Math.max(1, Math.min(4, digits)), '0');
      str = `${mantissa}E${expSign}${expDigits}`;
      explanation.push(
        `Magnitude exceeds Precision (${precision} significant digits), so ffGeneral switches to scientific notation.`
      );
    } else {
      explanation.push(
        `ffGeneral rounds to ${precision} total significant digit(s) and automatically strips trailing zeros after the decimal point.`
      );
      explanation.push(
        `Note: For standard non-scientific numbers, the Digits parameter (${digits}) does not force trailing zeros in ffGeneral.`
      );
    }
    formatted = (isNegative ? '-' : '') + str;
  } else {
    // ffCurrency, ffFixed, ffNumber
    const intDigitsCount = absNum >= 1 ? Math.floor(Math.log10(absNum)) + 1 : 1;

    if (intDigitsCount > precision) {
      // Delphi fallback when integer part has more digits than Precision
      const sci = absNum.toExponential(Math.max(0, precision - 1)).toUpperCase();
      formatted = (isNegative ? '-' : '') + sci;
      explanation.push(
        `Warning: The integer part has ${intDigitsCount} digits, which exceeds Precision (${precision}). Delphi falls back to scientific notation!`
      );
    } else {
      // Round to Precision significant digits first, then round to Digits decimal places
      const precAdjusted = applySignificantPrecision(absNum, precision);
      const fixedStr = precAdjusted.toFixed(digits);
      const [intPart, decPart] = fixedStr.split('.');

      const intFormatted =
        format === 'ffCurrency' || format === 'ffNumber' ? addThousands(intPart) : intPart;

      const numericBody = decPart !== undefined ? `${intFormatted}${decimalSep}${decPart}` : intFormatted;

      if (format === 'ffCurrency') {
        if (locale === 'ZA') {
          formatted = isNegative ? `-${currencySymbol}${numericBody}` : `${currencySymbol}${numericBody}`;
          explanation.push(
            `ffCurrency prepends the South African Rand symbol ("R ") with a space separator.`
          );
        } else {
          formatted = isNegative ? `-${currencySymbol}${numericBody}` : `${currencySymbol}${numericBody}`;
          explanation.push(`ffCurrency prepends the currency symbol ("$").`);
        }
        explanation.push(
          `Formats with thousand separators ("${thousandSep === ' ' ? 'space' : ','}") and rounds to exactly ${digits} decimal place(s).`
        );
      } else if (format === 'ffNumber') {
        formatted = (isNegative ? '-' : '') + numericBody;
        explanation.push(
          `ffNumber includes thousand separators ("${thousandSep === ' ' ? 'space' : ','}") and rounds to ${digits} decimal place(s), without a currency symbol.`
        );
      } else if (format === 'ffFixed') {
        formatted = (isNegative ? '-' : '') + numericBody;
        explanation.push(
          `ffFixed rounds to exactly ${digits} decimal place(s) with NO thousand separators and NO currency symbol.`
        );
      }

      if (absNum !== 0 && Number(absNum.toFixed(digits)) !== Number(precAdjusted.toFixed(digits))) {
        explanation.push(
          `Precision (${precision}) limited the total significant digits before rounding to ${digits} decimal places.`
        );
      }
    }
  }

  return { output: formatted, explanation };
}

/**
 * Helper: Simulates Delphi's StrToInt, TryStrToInt, StrToFloat, TryStrToFloat
 */
function evaluateDelphiValidation(rawInput) {
  const trimmed = rawInput.trim();

  // Delphi StrToInt allows leading/trailing spaces, optional +/-, and digits 0-9 only
  const isValidInt = trimmed.length > 0 && /^[+-]?\d+$/.test(trimmed);
  const parsedInt = isValidInt ? parseInt(trimmed, 10) : 0;
  // Check 32-bit signed integer range (-2147483648 to 2147483647)
  const inInt32Range = isValidInt && parsedInt >= -2147483648 && parsedInt <= 2147483647;

  // Delphi StrToFloat allows leading/trailing spaces and valid decimal float (dot decimal)
  const isValidFloat =
    trimmed.length > 0 && /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/.test(trimmed);
  const parsedFloat = isValidFloat ? parseFloat(trimmed) : 0;

  return {
    raw: rawInput,
    strToInt: {
      success: inInt32Range,
      value: inInt32Range ? parsedInt : null,
      error: inInt32Range ? null : `EConvertError: '${rawInput}' is not a valid integer value`
    },
    tryStrToInt: {
      returns: inInt32Range,
      outVar: inInt32Range ? parsedInt : 0
    },
    strToFloat: {
      success: isValidFloat,
      value: isValidFloat ? parsedFloat : null,
      error: isValidFloat ? null : `EConvertError: '${rawInput}' is not a valid floating point value`
    },
    tryStrToFloat: {
      returns: isValidFloat,
      outVar: isValidFloat ? parsedFloat : 0
    }
  };
}

export default function App() {
  const [darkMode, setDarkMode] = useState(false);
  const [activeTab, setActiveTab] = useState('tab1'); // 'tab1' | 'tab2' | 'tab3'

  // ============================================================================
  // TAB 1 STATE: Component-to-Variable & Validation ("Crash or Catch?")
  // ============================================================================
  const [vclState, setVclState] = useState({
    edtAge: '16',
    edtPrice: '14.99',
    sedQty: 4,
    chkMember: true,
    rgpSize: 1,
    cmbCity: 'Durban',
    dtpBirth: '2010-05-14',
    edtInitial: 'Thabo'
  });

  // Selected component conversion mapping for Memory Visualizer
  const [selectedMappingId, setSelectedMappingId] = useState('edtPrice_Real');

  // Validation "Crash or Catch?" active test input
  const [validationInput, setValidationInput] = useState('45.5');

  // ============================================================================
  // TAB 2 STATE: Live FloatToStrF Formatter Sandbox
  // ============================================================================
  const [fValInput, setFValInput] = useState('1250.567');
  const [fFormat, setFFormat] = useState('ffCurrency');
  const [fPrecision, setFPrecision] = useState(8);
  const [fDigits, setFDigits] = useState(2);
  const [fLocale, setFLocale] = useState('ZA'); // 'ZA' | 'US'
  const [showSpaces, setShowSpaces] = useState(true);
  const [copiedCode, setCopiedCode] = useState(false);

  // ============================================================================
  // TAB 3 STATE: Interactive Event Handler Trace Table
  // ============================================================================
  const [traceSedUnits, setTraceSedUnits] = useState(4);
  const [traceEdtRate, setTraceEdtRate] = useState('125.5');
  const [traceStep, setTraceStep] = useState(0); // 0 = initial, 1..4 = lines executed

  // ============================================================================
  // DERIVED DATA FOR TAB 1
  // ============================================================================
  const componentMappings = useMemo(() => {
    const ageValid = evaluateDelphiValidation(vclState.edtAge).strToInt;
    const priceValid = evaluateDelphiValidation(vclState.edtPrice).strToFloat;
    const initialChar = vclState.edtInitial.length > 0 ? vclState.edtInitial[0] : '';

    return [
      {
        id: 'edtAge_Int',
        component: 'edtAge.Text',
        vclType: 'TEdit',
        propType: 'String',
        rawPropDisplay: `'${vclState.edtAge}'`,
        charCells: vclState.edtAge.split(''),
        gateFn: 'StrToInt(edtAge.Text)',
        isConversion: true,
        targetVar: 'iAge',
        targetType: 'Integer',
        byteSize: '4 bytes (Signed 32-bit)',
        delphiCode: `iAge := StrToInt(edtAge.Text);`,
        resultDisplay: ageValid.success ? `${ageValid.value}` : 'EConvertError!',
        isError: !ageValid.success,
        errorMsg: ageValid.error
      },
      {
        id: 'edtPrice_Real',
        component: 'edtPrice.Text',
        vclType: 'TEdit',
        propType: 'String',
        rawPropDisplay: `'${vclState.edtPrice}'`,
        charCells: vclState.edtPrice.split(''),
        gateFn: 'StrToFloat(edtPrice.Text)',
        isConversion: true,
        targetVar: 'rPrice',
        targetType: 'Real / Double',
        byteSize: '8 bytes (IEEE 754 Float)',
        delphiCode: `rPrice := StrToFloat(edtPrice.Text);`,
        resultDisplay: priceValid.success ? `${priceValid.value}` : 'EConvertError!',
        isError: !priceValid.success,
        errorMsg: priceValid.error
      },
      {
        id: 'sedQty_Int',
        component: 'sedQty.Value',
        vclType: 'TSpinEdit',
        propType: 'Integer',
        rawPropDisplay: `${vclState.sedQty}`,
        charCells: null,
        gateFn: 'Direct Assignment (No Function)',
        isConversion: false,
        targetVar: 'iQty',
        targetType: 'Integer',
        byteSize: '4 bytes (Signed 32-bit)',
        delphiCode: `iQty := sedQty.Value;`,
        resultDisplay: `${vclState.sedQty}`,
        isError: false
      },
      {
        id: 'sedQty_Str',
        component: 'sedQty.Value',
        vclType: 'TSpinEdit',
        propType: 'Integer',
        rawPropDisplay: `${vclState.sedQty}`,
        charCells: null,
        gateFn: 'IntToStr(sedQty.Value)',
        isConversion: true,
        targetVar: 'lblOut.Caption',
        targetType: 'String',
        byteSize: 'Dynamic UnicodeString',
        delphiCode: `lblOut.Caption := IntToStr(sedQty.Value);`,
        resultDisplay: `'${vclState.sedQty}'`,
        isError: false
      },
      {
        id: 'chkMember_Bool',
        component: 'chkMember.Checked',
        vclType: 'TCheckBox',
        propType: 'Boolean',
        rawPropDisplay: vclState.chkMember ? 'True' : 'False',
        charCells: null,
        gateFn: 'Direct Assignment (No Function)',
        isConversion: false,
        targetVar: 'bMember',
        targetType: 'Boolean',
        byteSize: '1 byte (0 or 1)',
        delphiCode: `bMember := chkMember.Checked;`,
        resultDisplay: vclState.chkMember ? 'True' : 'False',
        isError: false
      },
      {
        id: 'chkMember_Str',
        component: 'chkMember.Checked',
        vclType: 'TCheckBox',
        propType: 'Boolean',
        rawPropDisplay: vclState.chkMember ? 'True' : 'False',
        charCells: null,
        gateFn: 'BoolToStr(chkMember.Checked, True)',
        isConversion: true,
        targetVar: 'sStatus',
        targetType: 'String',
        byteSize: 'Dynamic UnicodeString',
        delphiCode: `sStatus := BoolToStr(chkMember.Checked, True);`,
        resultDisplay: vclState.chkMember ? `'True'` : `'False'`,
        isError: false
      },
      {
        id: 'rgpSize_Int',
        component: 'rgpSize.ItemIndex',
        vclType: 'TRadioGroup',
        propType: 'Integer',
        rawPropDisplay: `${vclState.rgpSize}`,
        charCells: null,
        gateFn: 'Direct Assignment (0-based Index)',
        isConversion: false,
        targetVar: 'iChoice',
        targetType: 'Integer',
        byteSize: '4 bytes (Signed 32-bit)',
        delphiCode: `iChoice := rgpSize.ItemIndex;`,
        resultDisplay: `${vclState.rgpSize}`,
        isError: false
      },
      {
        id: 'cmbCity_Str',
        component: 'cmbCity.Text',
        vclType: 'TComboBox',
        propType: 'String',
        rawPropDisplay: `'${vclState.cmbCity}'`,
        charCells: vclState.cmbCity.split(''),
        gateFn: 'Direct Assignment (String → String)',
        isConversion: false,
        targetVar: 'sCity',
        targetType: 'String',
        byteSize: 'Dynamic UnicodeString',
        delphiCode: `sCity := cmbCity.Text;`,
        resultDisplay: `'${vclState.cmbCity}'`,
        isError: false
      },
      {
        id: 'dtpBirth_Str',
        component: 'dtpBirth.Date',
        vclType: 'TDateTimePicker',
        propType: 'TDate',
        rawPropDisplay: `${vclState.dtpBirth}`,
        charCells: null,
        gateFn: 'DateToStr(dtpBirth.Date)',
        isConversion: true,
        targetVar: 'sDate',
        targetType: 'String',
        byteSize: 'Dynamic UnicodeString',
        delphiCode: `sDate := DateToStr(dtpBirth.Date);`,
        resultDisplay: `'${vclState.dtpBirth.replace(/-/g, '/')}'`,
        isError: false
      },
      {
        id: 'edtInitial_Char',
        component: 'edtInitial.Text',
        vclType: 'TEdit',
        propType: 'String',
        rawPropDisplay: `'${vclState.edtInitial}'`,
        charCells: vclState.edtInitial.split(''),
        gateFn: 'Index [1] (1-Based String Indexing)',
        isConversion: true,
        targetVar: 'cInit',
        targetType: 'Char',
        byteSize: '2 bytes (UTF-16 WideChar)',
        delphiCode: `cInit := edtInitial.Text[1];`,
        resultDisplay: initialChar ? `'${initialChar}'` : 'ERangeError (Empty String!)',
        isError: !initialChar,
        errorMsg: 'Accessing [1] on an empty String causes a Range Check Error!'
      }
    ];
  }, [vclState]);

  const activeMapping =
    componentMappings.find((m) => m.id === selectedMappingId) || componentMappings[1];

  const validationResults = useMemo(
    () => evaluateDelphiValidation(validationInput),
    [validationInput]
  );

  // ============================================================================
  // DERIVED DATA FOR TAB 2
  // ============================================================================
  const parsedFVal = parseFloat(fValInput);
  const fResult = useMemo(
    () => simulateDelphiFloatToStrF(parsedFVal, fFormat, fPrecision, fDigits, fLocale),
    [parsedFVal, fFormat, fPrecision, fDigits, fLocale]
  );

  const comparisonMatrix = useMemo(() => {
    const formats = ['ffCurrency', 'ffFixed', 'ffNumber', 'ffGeneral'];
    return formats.map((fmt) => ({
      format: fmt,
      ...simulateDelphiFloatToStrF(parsedFVal, fmt, fPrecision, fDigits, fLocale)
    }));
  }, [parsedFVal, fPrecision, fDigits, fLocale]);

  const delphiSnippetTab2 = `lblOut.Caption := FloatToStrF(${
    Number.isFinite(parsedFVal) ? fValInput.trim() : '0'
  }, ${fFormat}, ${fPrecision}, ${fDigits});`;

  const handleCopyCode = () => {
    navigator.clipboard?.writeText(delphiSnippetTab2);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  // ============================================================================
  // DERIVED DATA FOR TAB 3 (TRACE TABLE)
  // ============================================================================
  const traceSimulation = useMemo(() => {
    const rateEval = evaluateDelphiValidation(traceEdtRate).strToFloat;
    const unitsVal = Number(traceSedUnits) || 0;
    const rateVal = rateEval.success ? rateEval.value : null;
    const totalVal = rateEval.success ? unitsVal * rateVal : null;
    const captionVal =
      rateEval.success && totalVal !== null
        ? simulateDelphiFloatToStrF(totalVal, 'ffCurrency', 8, 2, 'ZA').output
        : null;

    const rows = [
      {
        stepNum: 1,
        lineText: 'iUnits := sedUnits.Value;',
        iUnits: `${unitsVal}`,
        rRate: '?',
        rTotal: '?',
        lblTotal: `''`,
        error: false,
        note: `Reads Integer property sedUnits.Value (${unitsVal}) directly into iUnits.`
      },
      {
        stepNum: 2,
        lineText: 'rRate := StrToFloat(edtRate.Text);',
        iUnits: `${unitsVal}`,
        rRate: rateEval.success ? `${rateVal}` : 'CRASH!',
        rTotal: '?',
        lblTotal: `''`,
        error: !rateEval.success,
        errorMsg: rateEval.error,
        note: rateEval.success
          ? `Converts String '${traceEdtRate}' into Real value ${rateVal}.`
          : `Runtime Exception! StrToFloat('${traceEdtRate}') raised EConvertError.`
      },
      {
        stepNum: 3,
        lineText: 'rTotal := iUnits * rRate;',
        iUnits: `${unitsVal}`,
        rRate: rateEval.success ? `${rateVal}` : 'CRASH!',
        rTotal: rateEval.success ? `${Number(totalVal.toFixed(6))}` : '—',
        lblTotal: `''`,
        error: !rateEval.success,
        note: rateEval.success
          ? `Multiplies Integer (${unitsVal}) × Real (${rateVal}) → Real (${Number(
              totalVal.toFixed(6)
            )}).`
          : 'Execution halted on Line 2.'
      },
      {
        stepNum: 4,
        lineText: 'lblTotal.Caption := FloatToStrF(rTotal, ffCurrency, 8, 2);',
        iUnits: `${unitsVal}`,
        rRate: rateEval.success ? `${rateVal}` : 'CRASH!',
        rTotal: rateEval.success ? `${Number(totalVal.toFixed(6))}` : '—',
        lblTotal: rateEval.success ? `'${captionVal}'` : '—',
        error: !rateEval.success,
        note: rateEval.success
          ? `Formats rTotal as South African Rand currency with 2 decimal places: '${captionVal}'.`
          : 'Execution halted on Line 2.'
      }
    ];

    return { rows, rateEval };
  }, [traceSedUnits, traceEdtRate]);

  // Helper to render spaces visibly when toggled
  const renderVisibleString = (str) => {
    if (!showSpaces) return str;
    return str.split('').map((ch, idx) =>
      ch === ' ' ? (
        <span
          key={idx}
          title="Space character"
          className="inline-flex items-center justify-center px-0.5 mx-[1px] rounded bg-amber-500/20 text-amber-600 dark:text-amber-300 font-mono text-xs border border-amber-500/30"
        >
          ␣
        </span>
      ) : (
        <span key={idx}>{ch}</span>
      )
    );
  };

  // Theme utility classes
  const bgMain = darkMode ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-900';
  const cardBg = darkMode
    ? 'bg-slate-900 border-slate-800 shadow-lg shadow-black/20'
    : 'bg-white border-slate-200/90 shadow-sm';
  const subCardBg = darkMode
    ? 'bg-slate-800/70 border-slate-700/80'
    : 'bg-slate-50 border-slate-200/80';
  const inputBg = darkMode
    ? 'bg-slate-950 border-slate-700 text-slate-100 focus:border-blue-500'
    : 'bg-white border-slate-300 text-slate-900 focus:border-blue-600';
  const mutedText = darkMode ? 'text-slate-400' : 'text-slate-500';

  return (
    <div className={`min-h-screen transition-colors duration-200 ${bgMain} font-sans pb-12`}>
      {/* =====================================================================
          TOP DELPHI IDE WORKBENCH HEADER
      ===================================================================== */}
      <header
        className={`sticky top-0 z-30 border-b backdrop-blur-md ${
          darkMode
            ? 'bg-slate-900/90 border-slate-800'
            : 'bg-white/90 border-slate-200'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 flex items-center justify-center text-white shadow-md shadow-blue-600/20">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-blue-600/10 text-blue-600 dark:text-blue-400 border border-blue-600/20">
                  Grade 10 IT • CAPS Lab
                </span>
                <span className={`text-xs font-mono hidden sm:inline ${mutedText}`}>
                  Module 4: Data & Memory
                </span>
              </div>
              <h1 className="text-lg sm:text-xl font-bold tracking-tight">
                Delphi Input &amp; <span className="text-blue-600 dark:text-blue-400 font-mono">FloatToStrF</span> Sandbox
              </h1>
            </div>
          </div>

          {/* Theme Toggle */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setDarkMode(!darkMode)}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-sm font-medium transition ${
                darkMode
                  ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                  : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200/70'
              }`}
              title="Toggle IDE Theme"
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
              <span className="hidden sm:inline">{darkMode ? 'Light Lab' : 'Dark IDE'}</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <nav className="flex space-x-1 overflow-x-auto no-scrollbar" aria-label="Lab Tabs">
            <button
              onClick={() => setActiveTab('tab1')}
              className={`flex items-center gap-2 px-4 py-3 text-sm font-semibold border-b-2 whitespace-nowrap transition ${
                activeTab === 'tab1'
                  ? 'border-blue-600 text-blue-600 dark:text-blue-400 dark:border-blue-400'
                  : `border-transparent ${mutedText} hover:text-slate-700 dark:hover:text-slate-200`
              }`}
            >
              <Layers className="w-4 h-4" />
              <span>1. VCL Properties &amp; &ldquo;Crash or Catch?&rdquo;</span>
            </button>
            <button
              onClick={() => setActiveTab('tab2')}
              className={`flex items-center gap-2 px-4 py-3 text-sm font-semibold border-b-2 whitespace-nowrap transition ${
                activeTab === 'tab2'
                  ? 'border-blue-600 text-blue-600 dark:text-blue-400 dark:border-blue-400'
                  : `border-transparent ${mutedText} hover:text-slate-700 dark:hover:text-slate-200`
              }`}
            >
              <Sliders className="w-4 h-4" />
              <span>2. Live <code className="font-mono">FloatToStrF</code> Sandbox</span>
            </button>
            <button
              onClick={() => setActiveTab('tab3')}
              className={`flex items-center gap-2 px-4 py-3 text-sm font-semibold border-b-2 whitespace-nowrap transition ${
                activeTab === 'tab3'
                  ? 'border-blue-600 text-blue-600 dark:text-blue-400 dark:border-blue-400'
                  : `border-transparent ${mutedText} hover:text-slate-700 dark:hover:text-slate-200`
              }`}
            >
              <TableIcon className="w-4 h-4" />
              <span>3. Event Handler Trace Table</span>
            </button>
          </nav>
        </div>
      </header>

      {/* =====================================================================
          MAIN WORKSPACE CONTENT
      ===================================================================== */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6">
        {/* ===================================================================
            TAB 1: COMPONENT-TO-VARIABLE & VALIDATION ("CRASH OR CATCH?")
        =================================================================== */}
        {activeTab === 'tab1' && (
          <div className="space-y-6">
            {/* Top Split: VCL Form Simulator (Left) & Memory Visualizer (Right) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* LEFT: Realistic Delphi VCL Form Simulator */}
              <div className={`lg:col-span-5 rounded-2xl border overflow-hidden ${cardBg}`}>
                {/* Windows / Delphi Form Title Bar */}
                <div className="bg-gradient-to-r from-blue-700 to-blue-600 text-white px-4 py-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-sm bg-white/90 text-blue-700 flex items-center justify-center text-[9px] font-black">
                      D
                    </div>
                    <span className="font-mono text-xs font-semibold tracking-wide">
                      frmLabInput : TForm
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 opacity-80">
                    <span className="w-2.5 h-2.5 rounded-full bg-white/40"></span>
                    <span className="w-2.5 h-2.5 rounded-full bg-white/40"></span>
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-400"></span>
                  </div>
                </div>

                <div className="p-4 sm:p-5 space-y-3.5">
                  <p className={`text-xs ${mutedText}`}>
                    Edit any VCL component below or click <strong>Inspect</strong> to trace how its property converts into a Delphi variable in RAM.
                  </p>

                  {/* 1. edtAge (TEdit) */}
                  <div
                    onClick={() => setSelectedMappingId('edtAge_Int')}
                    className={`p-3 rounded-xl border transition cursor-pointer ${
                      selectedMappingId === 'edtAge_Int'
                        ? 'border-blue-500 ring-2 ring-blue-500/20 bg-blue-500/5'
                        : `${subCardBg} hover:border-blue-400/60`
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-mono text-xs font-bold text-blue-600 dark:text-blue-400">
                        edtAge.Text <span className={`font-normal ${mutedText}`}>(TEdit • String)</span>
                      </label>
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-blue-600/10 text-blue-600 dark:text-blue-300">
                        → iAge: Integer
                      </span>
                    </div>
                    <input
                      type="text"
                      value={vclState.edtAge}
                      onChange={(e) => {
                        setVclState({ ...vclState, edtAge: e.target.value });
                        setSelectedMappingId('edtAge_Int');
                      }}
                      className={`w-full px-3 py-1.5 rounded-lg border font-mono text-sm ${inputBg}`}
                    />
                  </div>

                  {/* 2. edtPrice (TEdit) */}
                  <div
                    onClick={() => setSelectedMappingId('edtPrice_Real')}
                    className={`p-3 rounded-xl border transition cursor-pointer ${
                      selectedMappingId === 'edtPrice_Real'
                        ? 'border-blue-500 ring-2 ring-blue-500/20 bg-blue-500/5'
                        : `${subCardBg} hover:border-blue-400/60`
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-mono text-xs font-bold text-blue-600 dark:text-blue-400">
                        edtPrice.Text <span className={`font-normal ${mutedText}`}>(TEdit • String)</span>
                      </label>
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-blue-600/10 text-blue-600 dark:text-blue-300">
                        → rPrice: Real
                      </span>
                    </div>
                    <input
                      type="text"
                      value={vclState.edtPrice}
                      onChange={(e) => {
                        setVclState({ ...vclState, edtPrice: e.target.value });
                        setSelectedMappingId('edtPrice_Real');
                      }}
                      className={`w-full px-3 py-1.5 rounded-lg border font-mono text-sm ${inputBg}`}
                    />
                  </div>

                  {/* 3. sedQty (TSpinEdit) */}
                  <div
                    onClick={() => setSelectedMappingId('sedQty_Int')}
                    className={`p-3 rounded-xl border transition cursor-pointer ${
                      selectedMappingId === 'sedQty_Int' || selectedMappingId === 'sedQty_Str'
                        ? 'border-blue-500 ring-2 ring-blue-500/20 bg-blue-500/5'
                        : `${subCardBg} hover:border-blue-400/60`
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="font-mono text-xs font-bold text-blue-600 dark:text-blue-400">
                        sedQty.Value <span className={`font-normal ${mutedText}`}>(TSpinEdit • Integer)</span>
                      </label>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedMappingId('sedQty_Int');
                          }}
                          className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                            selectedMappingId === 'sedQty_Int'
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'border-slate-400/40'
                          }`}
                        >
                          → iQty
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedMappingId('sedQty_Str');
                          }}
                          className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                            selectedMappingId === 'sedQty_Str'
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'border-slate-400/40'
                          }`}
                        >
                          → lblOut
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        value={vclState.sedQty}
                        onChange={(e) => {
                          setVclState({ ...vclState, sedQty: parseInt(e.target.value || '0', 10) });
                        }}
                        className={`w-full px-3 py-1.5 rounded-lg border font-mono text-sm ${inputBg}`}
                      />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setVclState({ ...vclState, sedQty: vclState.sedQty - 1 });
                        }}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-bold hover:bg-blue-500/10"
                      >
                        −
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setVclState({ ...vclState, sedQty: vclState.sedQty + 1 });
                        }}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-bold hover:bg-blue-500/10"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {/* 4. chkMember (TCheckBox) */}
                  <div
                    onClick={() => setSelectedMappingId('chkMember_Bool')}
                    className={`p-3 rounded-xl border transition cursor-pointer ${
                      selectedMappingId === 'chkMember_Bool' || selectedMappingId === 'chkMember_Str'
                        ? 'border-blue-500 ring-2 ring-blue-500/20 bg-blue-500/5'
                        : `${subCardBg} hover:border-blue-400/60`
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <label className="flex items-center gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={vclState.chkMember}
                          onChange={(e) =>
                            setVclState({ ...vclState, chkMember: e.target.checked })
                          }
                          className="w-4 h-4 rounded accent-blue-600"
                        />
                        <span className="font-mono text-xs font-bold text-blue-600 dark:text-blue-400">
                          chkMember.Checked
                        </span>
                      </label>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedMappingId('chkMember_Bool');
                          }}
                          className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                            selectedMappingId === 'chkMember_Bool'
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'border-slate-400/40'
                          }`}
                        >
                          → bMember
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedMappingId('chkMember_Str');
                          }}
                          className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                            selectedMappingId === 'chkMember_Str'
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'border-slate-400/40'
                          }`}
                        >
                          → sStatus
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* 5. rgpSize (TRadioGroup) */}
                  <div
                    onClick={() => setSelectedMappingId('rgpSize_Int')}
                    className={`p-3 rounded-xl border transition cursor-pointer ${
                      selectedMappingId === 'rgpSize_Int'
                        ? 'border-blue-500 ring-2 ring-blue-500/20 bg-blue-500/5'
                        : `${subCardBg} hover:border-blue-400/60`
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="font-mono text-xs font-bold text-blue-600 dark:text-blue-400">
                        rgpSize.ItemIndex <span className={`font-normal ${mutedText}`}>(TRadioGroup)</span>
                      </span>
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-blue-600/10 text-blue-600 dark:text-blue-300">
                        → iChoice: Integer
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {['0: Small', '1: Medium', '2: Large'].map((label, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setVclState({ ...vclState, rgpSize: idx });
                            setSelectedMappingId('rgpSize_Int');
                          }}
                          className={`py-1.5 px-2 rounded-lg border text-xs font-mono transition ${
                            vclState.rgpSize === idx
                              ? 'bg-blue-600 text-white border-blue-600 font-semibold'
                              : `${inputBg} hover:border-blue-400`
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 6. cmbCity (TComboBox) */}
                  <div
                    onClick={() => setSelectedMappingId('cmbCity_Str')}
                    className={`p-3 rounded-xl border transition cursor-pointer ${
                      selectedMappingId === 'cmbCity_Str'
                        ? 'border-blue-500 ring-2 ring-blue-500/20 bg-blue-500/5'
                        : `${subCardBg} hover:border-blue-400/60`
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-mono text-xs font-bold text-blue-600 dark:text-blue-400">
                        cmbCity.Text <span className={`font-normal ${mutedText}`}>(TComboBox • String)</span>
                      </label>
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-blue-600/10 text-blue-600 dark:text-blue-300">
                        → sCity: String
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={vclState.cmbCity}
                        onChange={(e) => {
                          setVclState({ ...vclState, cmbCity: e.target.value });
                          setSelectedMappingId('cmbCity_Str');
                        }}
                        className={`w-full px-3 py-1.5 rounded-lg border font-mono text-sm ${inputBg}`}
                      />
                      <select
                        value={vclState.cmbCity}
                        onChange={(e) => {
                          setVclState({ ...vclState, cmbCity: e.target.value });
                          setSelectedMappingId('cmbCity_Str');
                        }}
                        className={`px-2 py-1.5 rounded-lg border font-mono text-xs ${inputBg}`}
                      >
                        <option value="Durban">Durban</option>
                        <option value="Johannesburg">Johannesburg</option>
                        <option value="Cape Town">Cape Town</option>
                      </select>
                    </div>
                  </div>

                  {/* 7 & 8: dtpBirth & edtInitial in a compact 2-column row */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div
                      onClick={() => setSelectedMappingId('dtpBirth_Str')}
                      className={`p-3 rounded-xl border transition cursor-pointer ${
                        selectedMappingId === 'dtpBirth_Str'
                          ? 'border-blue-500 ring-2 ring-blue-500/20 bg-blue-500/5'
                          : `${subCardBg} hover:border-blue-400/60`
                      }`}
                    >
                      <label className="block font-mono text-xs font-bold text-blue-600 dark:text-blue-400 mb-1">
                        dtpBirth.Date
                      </label>
                      <input
                        type="date"
                        value={vclState.dtpBirth}
                        onChange={(e) => {
                          setVclState({ ...vclState, dtpBirth: e.target.value });
                          setSelectedMappingId('dtpBirth_Str');
                        }}
                        className={`w-full px-2.5 py-1.5 rounded-lg border font-mono text-xs ${inputBg}`}
                      />
                    </div>

                    <div
                      onClick={() => setSelectedMappingId('edtInitial_Char')}
                      className={`p-3 rounded-xl border transition cursor-pointer ${
                        selectedMappingId === 'edtInitial_Char'
                          ? 'border-blue-500 ring-2 ring-blue-500/20 bg-blue-500/5'
                          : `${subCardBg} hover:border-blue-400/60`
                      }`}
                    >
                      <label className="block font-mono text-xs font-bold text-blue-600 dark:text-blue-400 mb-1">
                        edtInitial.Text <span className={`font-normal ${mutedText}`}>([1] → Char)</span>
                      </label>
                      <input
                        type="text"
                        value={vclState.edtInitial}
                        onChange={(e) => {
                          setVclState({ ...vclState, edtInitial: e.target.value });
                          setSelectedMappingId('edtInitial_Char');
                        }}
                        className={`w-full px-2.5 py-1.5 rounded-lg border font-mono text-xs ${inputBg}`}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* RIGHT: Live Memory Visualizer */}
              <div className="lg:col-span-7 flex flex-col gap-6">
                <div className={`rounded-2xl border p-5 sm:p-6 ${cardBg}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <div className="flex items-center gap-2">
                      <Cpu className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                      <h2 className="text-base sm:text-lg font-bold">
                        Live Memory &amp; Conversion Gate Visualizer
                      </h2>
                    </div>
                    <span className="text-xs font-mono px-2.5 py-1 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 border border-indigo-500/20">
                      {activeMapping.vclType} → {activeMapping.targetType}
                    </span>
                  </div>

                  {/* Quick Selector Pills for all 10 conversions */}
                  <div className="flex flex-wrap gap-1.5 mb-5">
                    {componentMappings.map((m) => (
                      <button
                        key={m.id}
                        onClick={() => setSelectedMappingId(m.id)}
                        className={`px-2.5 py-1 rounded-lg font-mono text-xs border transition ${
                          selectedMappingId === m.id
                            ? 'bg-blue-600 text-white border-blue-600 font-semibold shadow-sm'
                            : `${subCardBg} hover:border-blue-400`
                        }`}
                      >
                        {m.component} → {m.targetVar}
                      </button>
                    ))}
                  </div>

                  {/* 3-Stage Memory Pipeline */}
                  <div className="grid grid-cols-1 md:grid-cols-11 gap-3 items-stretch">
                    {/* Stage 1: VCL Property in RAM */}
                    <div className={`md:col-span-4 rounded-xl border p-4 flex flex-col justify-between ${subCardBg}`}>
                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                          1. VCL Component Property
                        </div>
                        <div className="font-mono text-sm font-bold text-blue-600 dark:text-blue-400">
                          {activeMapping.component}
                        </div>
                        <div className={`text-xs font-mono mt-0.5 ${mutedText}`}>
                          Type: {activeMapping.propType}
                        </div>
                      </div>

                      <div className="my-4">
                        {activeMapping.charCells ? (
                          <div>
                            <div className={`text-[10px] font-mono mb-1.5 ${mutedText}`}>
                              1-Based Character Array in Memory:
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {activeMapping.charCells.length === 0 ? (
                                <span className="text-xs font-mono italic text-amber-500">
                                  Empty String (&apos;&apos;) • Length 0
                                </span>
                              ) : (
                                activeMapping.charCells.map((ch, idx) => (
                                  <div
                                    key={idx}
                                    className={`flex flex-col items-center border rounded px-2 py-1 font-mono ${
                                      activeMapping.id === 'edtInitial_Char' && idx === 0
                                        ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 font-bold'
                                        : darkMode
                                        ? 'border-slate-700 bg-slate-900'
                                        : 'border-slate-300 bg-white'
                                    }`}
                                  >
                                    <span className="text-[9px] text-slate-400">[{idx + 1}]</span>
                                    <span className="text-xs">
                                      &apos;{ch === ' ' ? '␣' : ch}&apos;
                                    </span>
                                  </div>
                                ))
                              )}
                            </div>
                          </div>
                        ) : (
                          <div
                            className={`p-3 rounded-lg border font-mono text-center text-base font-bold ${
                              darkMode
                                ? 'bg-slate-900 border-slate-700'
                                : 'bg-white border-slate-300'
                            }`}
                          >
                            {activeMapping.rawPropDisplay}
                          </div>
                        )}
                      </div>

                      <div className={`text-[11px] ${mutedText}`}>
                        Stored inside GUI object heap
                      </div>
                    </div>

                    {/* Stage 2: Conversion Gate */}
                    <div className="md:col-span-3 flex flex-col items-center justify-center p-3 rounded-xl border border-dashed border-blue-500/40 bg-blue-500/5 text-center">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400 mb-1">
                        {activeMapping.isConversion ? '2. Conversion Gate' : '2. Direct Copy'}
                      </span>
                      <div className="my-2 px-2.5 py-2 rounded-lg bg-blue-600 text-white font-mono text-xs font-semibold shadow-sm w-full break-words">
                        {activeMapping.gateFn}
                      </div>
                      <ArrowRight className="w-5 h-5 text-blue-500 hidden md:block mt-1" />
                    </div>

                    {/* Stage 3: Target Variable Box */}
                    <div
                      className={`md:col-span-4 rounded-xl border p-4 flex flex-col justify-between ${
                        activeMapping.isError
                          ? 'border-rose-500/60 bg-rose-500/10'
                          : 'border-emerald-500/40 bg-emerald-500/5'
                      }`}
                    >
                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                          3. Target Variable Box
                        </div>
                        <div className="font-mono text-sm font-bold text-emerald-600 dark:text-emerald-400">
                          {activeMapping.targetVar}
                        </div>
                        <div className={`text-xs font-mono mt-0.5 ${mutedText}`}>
                          Type: {activeMapping.targetType}
                        </div>
                      </div>

                      <div className="my-4">
                        <div
                          className={`p-3 rounded-lg border font-mono text-center text-base font-bold break-all ${
                            activeMapping.isError
                              ? 'bg-rose-950/80 border-rose-500 text-rose-200'
                              : darkMode
                              ? 'bg-slate-900 border-emerald-500/40 text-emerald-300'
                              : 'bg-white border-emerald-400 text-emerald-700'
                          }`}
                        >
                          {activeMapping.resultDisplay}
                        </div>
                      </div>

                      <div className={`text-[11px] font-mono ${mutedText}`}>
                        {activeMapping.byteSize}
                      </div>
                    </div>
                  </div>

                  {/* Generated Delphi Statement */}
                  <div className="mt-4 p-3.5 rounded-xl bg-slate-900 text-slate-100 font-mono text-xs sm:text-sm flex flex-wrap items-center justify-between gap-2 border border-slate-800">
                    <div>
                      <span className="text-slate-400 mr-2">// Delphi Statement:</span>
                      <span className="text-sky-300">{activeMapping.delphiCode}</span>
                    </div>
                    {activeMapping.isError && (
                      <span className="text-xs text-rose-400 flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5" /> {activeMapping.errorMsg}
                      </span>
                    )}
                  </div>
                </div>

                {/* =============================================================
                    "CRASH OR CATCH?" INTERACTIVE VALIDATION TESTER
                ============================================================= */}
                <div className={`rounded-2xl border p-5 sm:p-6 ${cardBg}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2">
                      <ShieldAlert className="w-5 h-5 text-amber-500" />
                      <h2 className="text-base sm:text-lg font-bold">
                        Defensive Validation Lab: &ldquo;Crash or Catch?&rdquo;
                      </h2>
                    </div>
                    <span className={`text-xs font-mono ${mutedText}`}>
                      TryStrToInt &amp; TryStrToFloat
                    </span>
                  </div>

                  <p className={`text-xs sm:text-sm mb-4 ${mutedText}`}>
                    Test how raw user strings behave in standard <code className="font-mono text-blue-600 dark:text-blue-400">StrToInt</code>/<code className="font-mono text-blue-600 dark:text-blue-400">StrToFloat</code> versus safe <code className="font-mono text-emerald-600 dark:text-emerald-400">TryStrToInt</code>/<code className="font-mono text-emerald-600 dark:text-emerald-400">TryStrToFloat</code>. Note that Delphi resets the <code className="font-mono">var</code> parameter to <code className="font-mono font-bold">0</code> when validation fails!
                  </p>

                  {/* Preset Input Buttons */}
                  <div className="flex flex-wrap items-center gap-2 mb-4">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 mr-1">
                      Exam Presets:
                    </span>
                    {[
                      { label: '"45"', val: '45' },
                      { label: '"45.5"', val: '45.5' },
                      { label: '"" (Empty)', val: '' },
                      { label: '"R50"', val: 'R50' },
                      { label: '" 12 "', val: ' 12 ' }
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        onClick={() => setValidationInput(preset.val)}
                        className={`px-3 py-1.5 rounded-lg font-mono text-xs border transition ${
                          validationInput === preset.val
                            ? 'bg-amber-500 text-white border-amber-500 font-bold shadow-sm'
                            : `${subCardBg} hover:border-amber-400`
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  {/* Custom Test Input */}
                  <div className="mb-5">
                    <label className="block text-xs font-mono font-semibold mb-1">
                      edtTest.Text Input String:
                    </label>
                    <input
                      type="text"
                      value={validationInput}
                      onChange={(e) => setValidationInput(e.target.value)}
                      placeholder="Type any test string..."
                      className={`w-full px-3.5 py-2 rounded-xl border font-mono text-sm ${inputBg}`}
                    />
                  </div>

                  {/* Side-by-Side Comparison Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Integer Conversion Card */}
                    <div className={`rounded-xl border p-4 ${subCardBg}`}>
                      <div className="text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400 mb-3">
                        Whole Number (Integer)
                      </div>

                      {/* Standard StrToInt */}
                      <div className="mb-3 pb-3 border-b border-slate-200 dark:border-slate-700">
                        <div className="flex items-center justify-between text-xs font-mono mb-1">
                          <span>iNum := StrToInt(edtTest.Text);</span>
                          {validationResults.strToInt.success ? (
                            <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold">
                              OK
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-600 dark:text-rose-400 font-bold">
                              CRASH!
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-mono">
                          {validationResults.strToInt.success ? (
                            <span className="text-emerald-600 dark:text-emerald-400">
                              iNum = {validationResults.strToInt.value}
                            </span>
                          ) : (
                            <span className="text-rose-500">
                              {validationResults.strToInt.error}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Safe TryStrToInt */}
                      <div>
                        <div className="flex items-center justify-between text-xs font-mono mb-1.5">
                          <span>TryStrToInt(edtTest.Text, iNum)</span>
                          <span
                            className={`px-2 py-0.5 rounded font-bold ${
                              validationResults.tryStrToInt.returns
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            Returns: {validationResults.tryStrToInt.returns ? 'True' : 'False'}
                          </span>
                        </div>
                        <div
                          className={`p-2 rounded-lg border font-mono text-xs flex items-center justify-between ${
                            darkMode
                              ? 'bg-slate-900 border-slate-700'
                              : 'bg-white border-slate-300'
                          }`}
                        >
                          <span className={mutedText}>var iNum in RAM:</span>
                          <span className="font-bold text-blue-600 dark:text-blue-400">
                            {validationResults.tryStrToInt.outVar}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Real / Float Conversion Card */}
                    <div className={`rounded-xl border p-4 ${subCardBg}`}>
                      <div className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 mb-3">
                        Decimal Number (Real / Double)
                      </div>

                      {/* Standard StrToFloat */}
                      <div className="mb-3 pb-3 border-b border-slate-200 dark:border-slate-700">
                        <div className="flex items-center justify-between text-xs font-mono mb-1">
                          <span>rNum := StrToFloat(edtTest.Text);</span>
                          {validationResults.strToFloat.success ? (
                            <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold">
                              OK
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-600 dark:text-rose-400 font-bold">
                              CRASH!
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-mono">
                          {validationResults.strToFloat.success ? (
                            <span className="text-emerald-600 dark:text-emerald-400">
                              rNum = {validationResults.strToFloat.value}
                            </span>
                          ) : (
                            <span className="text-rose-500">
                              {validationResults.strToFloat.error}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Safe TryStrToFloat */}
                      <div>
                        <div className="flex items-center justify-between text-xs font-mono mb-1.5">
                          <span>TryStrToFloat(edtTest.Text, rNum)</span>
                          <span
                            className={`px-2 py-0.5 rounded font-bold ${
                              validationResults.tryStrToFloat.returns
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            Returns: {validationResults.tryStrToFloat.returns ? 'True' : 'False'}
                          </span>
                        </div>
                        <div
                          className={`p-2 rounded-lg border font-mono text-xs flex items-center justify-between ${
                            darkMode
                              ? 'bg-slate-900 border-slate-700'
                              : 'bg-white border-slate-300'
                          }`}
                        >
                          <span className={mutedText}>var rNum in RAM:</span>
                          <span className="font-bold text-indigo-600 dark:text-indigo-400">
                            {validationResults.tryStrToFloat.outVar}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ===================================================================
            TAB 2: LIVE FLOATTOSTRF FORMATTER SANDBOX
        =================================================================== */}
        {activeTab === 'tab2' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* LEFT: Parameter Controls */}
              <div className={`lg:col-span-5 rounded-2xl border p-5 sm:p-6 space-y-5 ${cardBg}`}>
                <div className="flex items-center justify-between">
                  <h2 className="text-base sm:text-lg font-bold flex items-center gap-2">
                    <Sliders className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                    <span>Parameters</span>
                  </h2>

                  {/* ZA vs US Locale Toggle */}
                  <div className="flex items-center rounded-lg border border-slate-300 dark:border-slate-700 p-0.5 text-xs font-mono">
                    <button
                      onClick={() => setFLocale('ZA')}
                      className={`px-2.5 py-1 rounded-md transition ${
                        fLocale === 'ZA'
                          ? 'bg-blue-600 text-white font-bold'
                          : mutedText
                      }`}
                    >
                      ZA (R 1 250.57)
                    </button>
                    <button
                      onClick={() => setFLocale('US')}
                      className={`px-2.5 py-1 rounded-md transition ${
                        fLocale === 'US'
                          ? 'bg-blue-600 text-white font-bold'
                          : mutedText
                      }`}
                    >
                      US ($1,250.57)
                    </button>
                  </div>
                </div>

                {/* 1. Value Parameter */}
                <div>
                  <label className="block text-xs font-mono font-bold text-blue-600 dark:text-blue-400 mb-1.5">
                    1. Value <span className={`font-normal ${mutedText}`}>(Real / Double)</span>
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={fValInput}
                    onChange={(e) => setFValInput(e.target.value)}
                    className={`w-full px-3.5 py-2 rounded-xl border font-mono text-base font-bold ${inputBg}`}
                  />
                  {/* Quick Presets */}
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {['1250.567', '12.500', '502.0', '0.00456', '9876543.21'].map((preset) => (
                      <button
                        key={preset}
                        onClick={() => setFValInput(preset)}
                        className={`px-2.5 py-1 rounded-lg font-mono text-xs border transition ${
                          fValInput === preset
                            ? 'bg-blue-600 text-white border-blue-600 font-semibold'
                            : `${subCardBg} hover:border-blue-400`
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 2. Format Parameter */}
                <div>
                  <label className="block text-xs font-mono font-bold text-blue-600 dark:text-blue-400 mb-1.5">
                    2. Format <span className={`font-normal ${mutedText}`}>(TFloatFormat)</span>
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { id: 'ffCurrency', desc: 'Currency + Separators' },
                      { id: 'ffFixed', desc: 'Fixed Decimals Only' },
                      { id: 'ffNumber', desc: 'Separators + Decimals' },
                      { id: 'ffGeneral', desc: 'Drops Trailing Zeros' }
                    ].map((fmt) => (
                      <button
                        key={fmt.id}
                        onClick={() => setFFormat(fmt.id)}
                        className={`p-2.5 rounded-xl border text-left transition ${
                          fFormat === fmt.id
                            ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                            : `${subCardBg} hover:border-blue-400`
                        }`}
                      >
                        <div className="font-mono text-xs font-bold">{fmt.id}</div>
                        <div
                          className={`text-[11px] mt-0.5 ${
                            fFormat === fmt.id ? 'text-blue-100' : mutedText
                          }`}
                        >
                          {fmt.desc}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* 3. Precision Parameter */}
                <div className={`p-3.5 rounded-xl border ${subCardBg}`}>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-mono font-bold text-blue-600 dark:text-blue-400">
                      3. Precision <span className={`font-normal ${mutedText}`}>(Total Sig. Digits)</span>
                    </label>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => setFPrecision(Math.max(1, fPrecision - 1))}
                        className="w-6 h-6 rounded border border-slate-400/40 font-bold text-xs"
                      >
                        −
                      </button>
                      <span className="w-7 text-center font-mono text-sm font-bold">
                        {fPrecision}
                      </span>
                      <button
                        onClick={() => setFPrecision(Math.min(15, fPrecision + 1))}
                        className="w-6 h-6 rounded border border-slate-400/40 font-bold text-xs"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="15"
                    value={fPrecision}
                    onChange={(e) => setFPrecision(parseInt(e.target.value, 10))}
                    className="w-full accent-blue-600 cursor-pointer"
                  />
                  <div className={`flex justify-between text-[10px] font-mono mt-1 ${mutedText}`}>
                    <span>1 (Min)</span>
                    <span>8 (CAPS Default)</span>
                    <span>15 (Double Max)</span>
                  </div>
                </div>

                {/* 4. Digits Parameter */}
                <div className={`p-3.5 rounded-xl border ${subCardBg}`}>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-mono font-bold text-blue-600 dark:text-blue-400">
                      4. Digits <span className={`font-normal ${mutedText}`}>(Decimal Places)</span>
                    </label>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => setFDigits(Math.max(0, fDigits - 1))}
                        className="w-6 h-6 rounded border border-slate-400/40 font-bold text-xs"
                      >
                        −
                      </button>
                      <span className="w-7 text-center font-mono text-sm font-bold">
                        {fDigits}
                      </span>
                      <button
                        onClick={() => setFDigits(Math.min(6, fDigits + 1))}
                        className="w-6 h-6 rounded border border-slate-400/40 font-bold text-xs"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="6"
                    value={fDigits}
                    onChange={(e) => setFDigits(parseInt(e.target.value, 10))}
                    className="w-full accent-blue-600 cursor-pointer"
                  />
                  <div className={`flex justify-between text-[10px] font-mono mt-1 ${mutedText}`}>
                    <span>0 (Whole)</span>
                    <span>2 (Cents)</span>
                    <span>6</span>
                  </div>
                </div>
              </div>

              {/* RIGHT: Rendered TLabel Output, Syntax Code & Explanation */}
              <div className="lg:col-span-7 flex flex-col gap-6">
                {/* Live Code & Rendered TLabel Card */}
                <div className={`rounded-2xl border p-5 sm:p-6 ${cardBg}`}>
                  {/* Live Delphi Code Bar */}
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <Code2 className="w-4 h-4 text-blue-500" /> Live Delphi Statement
                    </span>
                    <button
                      onClick={handleCopyCode}
                      className="flex items-center gap-1.5 text-xs font-mono px-2.5 py-1 rounded-lg bg-blue-600/10 text-blue-600 dark:text-blue-400 hover:bg-blue-600/20 transition"
                    >
                      {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedCode ? 'Copied!' : 'Copy Code'}</span>
                    </button>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-950 text-slate-100 font-mono text-sm sm:text-base overflow-x-auto border border-slate-800 mb-5">
                    <span className="text-slate-300">lblOut.Caption := </span>
                    <span className="text-amber-300 font-semibold">FloatToStrF</span>
                    <span className="text-slate-400">(</span>
                    <span className="text-emerald-400">
                      {Number.isFinite(parsedFVal) ? fValInput.trim() : '0'}
                    </span>
                    <span className="text-slate-400">, </span>
                    <span className="text-sky-400 font-semibold">{fFormat}</span>
                    <span className="text-slate-400">, </span>
                    <span className="text-purple-400">{fPrecision}</span>
                    <span className="text-slate-400">, </span>
                    <span className="text-rose-400">{fDigits}</span>
                    <span className="text-slate-400">);</span>
                  </div>

                  {/* Rendered TLabel Display */}
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Rendered <code className="font-mono">lblOut.Caption</code> Output
                    </span>
                    <button
                      onClick={() => setShowSpaces(!showSpaces)}
                      className={`flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg border transition ${
                        showSpaces
                          ? 'bg-amber-500/15 border-amber-500/40 text-amber-600 dark:text-amber-300 font-semibold'
                          : `${subCardBg} ${mutedText}`
                      }`}
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{showSpaces ? 'Spaces Highlighted (␣)' : 'Show Spaces'}</span>
                    </button>
                  </div>

                  <div
                    className={`p-6 rounded-2xl border-2 border-dashed flex flex-col items-center justify-center text-center min-h-[120px] ${
                      darkMode
                        ? 'bg-slate-950/80 border-blue-500/40'
                        : 'bg-blue-50/50 border-blue-300'
                    }`}
                  >
                    <div className="text-2xl sm:text-4xl font-mono font-extrabold tracking-tight text-blue-600 dark:text-blue-400 break-all">
                      &apos;{renderVisibleString(fResult.output)}&apos;
                    </div>
                    <div className={`text-xs font-mono mt-2 ${mutedText}`}>
                      String Length: {fResult.output.length} character(s)
                    </div>
                  </div>

                  {/* Step-by-Step Plain-English Explanation */}
                  <div className={`mt-5 p-4 rounded-xl border ${subCardBg}`}>
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400 mb-2">
                      <Info className="w-4 h-4" /> Why did Delphi produce this output?
                    </div>
                    <ul className="space-y-1.5 text-xs sm:text-sm">
                      {fResult.explanation.map((line, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="text-blue-500 font-bold mt-0.5">•</span>
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Comparison Matrix Across All 4 Formats */}
                <div className={`rounded-2xl border p-5 sm:p-6 ${cardBg}`}>
                  <h3 className="text-sm sm:text-base font-bold mb-1">
                    Side-by-Side Format Comparison Matrix
                  </h3>
                  <p className={`text-xs mb-4 ${mutedText}`}>
                    Comparing <code className="font-mono font-bold">{Number.isFinite(parsedFVal) ? fValInput.trim() : '0'}</code> across all 4 formats with <code className="font-mono">Precision = {fPrecision}</code> and <code className="font-mono">Digits = {fDigits}</code>:
                  </p>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse font-mono text-xs sm:text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 text-xs">
                          <th className="py-2.5 px-3">Format Constant</th>
                          <th className="py-2.5 px-3">Rendered String ({fLocale})</th>
                          <th className="py-2.5 px-3 hidden sm:table-cell">Exam Rule Summary</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                        {comparisonMatrix.map((row) => {
                          const isSelected = row.format === fFormat;
                          const ruleSummary =
                            row.format === 'ffCurrency'
                              ? 'Currency symbol + thousand sep + fixed decimals'
                              : row.format === 'ffFixed'
                              ? 'Fixed decimals, NO thousand separators'
                              : row.format === 'ffNumber'
                              ? 'Thousand separators + fixed decimals, no currency'
                              : 'Strips trailing zeros; uses Precision sig. digits';

                          return (
                            <tr
                              key={row.format}
                              onClick={() => setFFormat(row.format)}
                              className={`cursor-pointer transition ${
                                isSelected
                                  ? 'bg-blue-600/10 font-bold'
                                  : 'hover:bg-slate-500/5'
                              }`}
                            >
                              <td className="py-3 px-3 text-blue-600 dark:text-blue-400">
                                {row.format}
                              </td>
                              <td className="py-3 px-3">
                                &apos;{renderVisibleString(row.output)}&apos;
                              </td>
                              <td className={`py-3 px-3 font-sans text-xs hidden sm:table-cell ${mutedText}`}>
                                {ruleSummary}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ===================================================================
            TAB 3: INTERACTIVE EVENT HANDLER TRACE TABLE
        =================================================================== */}
        {activeTab === 'tab3' && (
          <div className="space-y-6">
            {/* Top Controls & Inputs Bar */}
            <div className={`rounded-2xl border p-5 sm:p-6 ${cardBg}`}>
              <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <h2 className="text-base sm:text-lg font-bold flex items-center gap-2">
                    <Terminal className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                    <span>Event Handler Trace Debugger: <code className="font-mono">TfrmCalc.btnCalcClick</code></span>
                  </h2>
                  <p className={`text-xs sm:text-sm mt-0.5 ${mutedText}`}>
                    Step through each line of code to watch variables transition from uninitialized (<code className="font-mono">?</code>) to formatted output.
                  </p>
                </div>

                {/* Debugger Step Controls */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => setTraceStep(Math.max(0, traceStep - 1))}
                    disabled={traceStep === 0}
                    className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition disabled:opacity-40 ${subCardBg}`}
                  >
                    <StepBack className="w-4 h-4" />
                    <span>Step Back</span>
                  </button>
                  <button
                    onClick={() => {
                      // Stop advancing if line 2 crashed
                      if (traceStep === 2 && !traceSimulation.rateEval.success) return;
                      setTraceStep(Math.min(4, traceStep + 1));
                    }}
                    disabled={
                      traceStep === 4 || (traceStep >= 2 && !traceSimulation.rateEval.success)
                    }
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm transition disabled:opacity-40"
                  >
                    <StepForward className="w-4 h-4" />
                    <span>{traceStep === 0 ? 'Start Trace (Line 1)' : 'Step Forward'}</span>
                  </button>
                  <button
                    onClick={() => setTraceStep(4)}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm transition"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Run All</span>
                  </button>
                  <button
                    onClick={() => setTraceStep(0)}
                    className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition ${subCardBg}`}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset</span>
                  </button>
                </div>
              </div>

              {/* Editable Component Inputs for the Trace */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-5">
                <div className={`p-3.5 rounded-xl border ${subCardBg}`}>
                  <label className="block font-mono text-xs font-bold text-blue-600 dark:text-blue-400 mb-1">
                    sedUnits.Value <span className={`font-normal ${mutedText}`}>(TSpinEdit)</span>
                  </label>
                  <input
                    type="number"
                    value={traceSedUnits}
                    onChange={(e) => {
                      setTraceSedUnits(parseInt(e.target.value || '0', 10));
                      setTraceStep(0);
                    }}
                    className={`w-full px-3 py-1.5 rounded-lg border font-mono text-sm ${inputBg}`}
                  />
                </div>

                <div className={`p-3.5 rounded-xl border ${subCardBg}`}>
                  <label className="block font-mono text-xs font-bold text-blue-600 dark:text-blue-400 mb-1">
                    edtRate.Text <span className={`font-normal ${mutedText}`}>(TEdit • String)</span>
                  </label>
                  <input
                    type="text"
                    value={traceEdtRate}
                    onChange={(e) => {
                      setTraceEdtRate(e.target.value);
                      setTraceStep(0);
                    }}
                    className={`w-full px-3 py-1.5 rounded-lg border font-mono text-sm ${inputBg}`}
                  />
                </div>

                <div className={`p-3.5 rounded-xl border flex flex-col justify-between ${subCardBg}`}>
                  <span className="text-xs font-semibold text-slate-400">Quick Scenario Presets:</span>
                  <div className="flex flex-wrap gap-2 mt-1.5">
                    <button
                      onClick={() => {
                        setTraceSedUnits(4);
                        setTraceEdtRate('125.5');
                        setTraceStep(4);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-blue-600/10 text-blue-600 dark:text-blue-300 font-mono text-xs border border-blue-500/20 hover:bg-blue-600/20"
                    >
                      Exam Default (4, &apos;125.5&apos;)
                    </button>
                    <button
                      onClick={() => {
                        setTraceSedUnits(3);
                        setTraceEdtRate('R125.50');
                        setTraceStep(2);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-300 font-mono text-xs border border-rose-500/20 hover:bg-rose-500/20"
                    >
                      Trigger Crash (&apos;R125.50&apos;)
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Split Code Viewer (Left) & Live Trace Table (Right) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* LEFT: Syntax-Highlighted Delphi Procedure */}
              <div className="lg:col-span-5 rounded-2xl bg-slate-950 text-slate-100 border border-slate-800 p-5 font-mono text-xs sm:text-sm overflow-x-auto shadow-lg">
                <div className="flex items-center justify-between text-xs text-slate-400 pb-3 mb-3 border-b border-slate-800">
                  <span>UnitCalc_u.pas</span>
                  <span>Step {traceStep} of 4</span>
                </div>

                <div className="space-y-1 leading-relaxed">
                  <div className="text-sky-400">
                    <span className="font-bold">procedure</span> TfrmCalc.btnCalcClick(Sender: TObject);
                  </div>
                  <div className="text-sky-400 font-bold">var</div>
                  <div className="pl-4 text-slate-300">iUnits : Integer;</div>
                  <div className="pl-4 text-slate-300">rRate, rTotal : Real;</div>
                  <div className="text-sky-400 font-bold">begin</div>

                  {/* Executable Lines 1..4 */}
                  {[
                    {
                      step: 1,
                      code: `iUnits := sedUnits.Value;`,
                      comment: `// = ${traceSedUnits}`
                    },
                    {
                      step: 2,
                      code: `rRate := StrToFloat(edtRate.Text);`,
                      comment: `// = '${traceEdtRate}'`
                    },
                    {
                      step: 3,
                      code: `rTotal := iUnits * rRate;`,
                      comment: ''
                    },
                    {
                      step: 4,
                      code: `lblTotal.Caption := FloatToStrF(rTotal, ffCurrency, 8, 2);`,
                      comment: ''
                    }
                  ].map((line) => {
                    const isActive = traceStep === line.step;
                    const isCrashLine = line.step === 2 && traceStep >= 2 && !traceSimulation.rateEval.success;

                    return (
                      <div
                        key={line.step}
                        onClick={() => {
                          if (line.step > 2 && !traceSimulation.rateEval.success) {
                            setTraceStep(2);
                          } else {
                            setTraceStep(line.step);
                          }
                        }}
                        className={`pl-3 pr-2 py-1.5 rounded-lg cursor-pointer transition flex items-start justify-between gap-2 ${
                          isCrashLine
                            ? 'bg-rose-600/30 border border-rose-500 text-rose-200'
                            : isActive
                            ? 'bg-blue-600/30 border border-blue-500 text-white font-semibold'
                            : 'hover:bg-slate-900 text-slate-200'
                        }`}
                      >
                        <div>
                          <span className="inline-block w-5 text-slate-500 select-none">
                            {isActive ? '▶' : `${line.step}.`}
                          </span>
                          <span>{line.code}</span>
                          {line.comment && (
                            <span className="text-emerald-400/80 ml-2 text-xs">{line.comment}</span>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  <div className="text-sky-400 font-bold">end;</div>
                </div>

                {/* Active Step Explanation Box */}
                <div className="mt-5 p-3.5 rounded-xl bg-slate-900 border border-slate-800 font-sans text-xs">
                  {traceStep === 0 ? (
                    <div className="text-slate-400">
                      Click <strong>Step Forward</strong> or click any executable line above to begin tracing memory states.
                    </div>
                  ) : (
                    <div>
                      <div className="font-bold text-blue-400 mb-1">
                        Line {traceStep} Execution Note:
                      </div>
                      <div className="text-slate-200">
                        {traceSimulation.rows[traceStep - 1].note}
                      </div>
                      {traceSimulation.rows[traceStep - 1].error && (
                        <div className="mt-2 p-2 rounded bg-rose-950 border border-rose-500/50 text-rose-300 font-mono">
                          {traceSimulation.rows[traceStep - 1].errorMsg}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* RIGHT: CAPS Exam Trace Table */}
              <div className={`lg:col-span-7 rounded-2xl border p-5 sm:p-6 flex flex-col justify-between ${cardBg}`}>
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-base font-bold">CAPS Assessment Trace Table</h3>
                    <span className="text-xs font-mono px-2.5 py-1 rounded bg-blue-600/10 text-blue-600 dark:text-blue-400">
                      ? = Uninitialized RAM
                    </span>
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                    <table className="w-full text-left border-collapse font-mono text-xs sm:text-sm">
                      <thead>
                        <tr
                          className={`border-b ${
                            darkMode
                              ? 'bg-slate-800/90 border-slate-700 text-slate-200'
                              : 'bg-slate-100 border-slate-200 text-slate-700'
                          }`}
                        >
                          <th className="py-3 px-3">Line</th>
                          <th className="py-3 px-3">
                            iUnits
                            <div className="text-[10px] font-normal text-slate-400">Integer</div>
                          </th>
                          <th className="py-3 px-3">
                            rRate
                            <div className="text-[10px] font-normal text-slate-400">Real</div>
                          </th>
                          <th className="py-3 px-3">
                            rTotal
                            <div className="text-[10px] font-normal text-slate-400">Real</div>
                          </th>
                          <th className="py-3 px-3">
                            lblTotal.Caption
                            <div className="text-[10px] font-normal text-slate-400">String</div>
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                        {/* Initial Declaration Row (Step 0) */}
                        <tr
                          className={
                            traceStep === 0
                              ? 'bg-blue-500/10 font-semibold'
                              : mutedText
                          }
                        >
                          <td className="py-2.5 px-3 text-xs">var / begin</td>
                          <td className="py-2.5 px-3">?</td>
                          <td className="py-2.5 px-3">?</td>
                          <td className="py-2.5 px-3">?</td>
                          <td className="py-2.5 px-3">&apos;&apos;</td>
                        </tr>

                        {/* Executed Rows up to traceStep */}
                        {traceSimulation.rows.slice(0, traceStep).map((row) => {
                          const isCurrent = row.stepNum === traceStep;
                          return (
                            <tr
                              key={row.stepNum}
                              className={
                                row.error
                                  ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300 font-bold'
                                  : isCurrent
                                  ? 'bg-blue-600/10 font-bold'
                                  : ''
                              }
                            >
                              <td className="py-3 px-3 text-xs max-w-[170px] truncate" title={row.lineText}>
                                {row.lineText}
                              </td>
                              <td className="py-3 px-3">{row.iUnits}</td>
                              <td className="py-3 px-3">{row.rRate}</td>
                              <td className="py-3 px-3">{row.rTotal}</td>
                              <td className="py-3 px-3 text-emerald-600 dark:text-emerald-400">
                                {row.lblTotal}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Live RAM State Cards at Current Step */}
                <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                    Current Variable Memory Snapshot (After Step {traceStep})
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
                    {(() => {
                      const currentSnapshot =
                        traceStep === 0
                          ? { iUnits: '?', rRate: '?', rTotal: '?', lblTotal: `''` }
                          : traceSimulation.rows[traceStep - 1];
                      return [
                        { name: 'iUnits', type: 'Integer', val: currentSnapshot.iUnits },
                        { name: 'rRate', type: 'Real', val: currentSnapshot.rRate },
                        { name: 'rTotal', type: 'Real', val: currentSnapshot.rTotal },
                        { name: 'lblTotal.Caption', type: 'String', val: currentSnapshot.lblTotal }
                      ].map((box) => (
                        <div
                          key={box.name}
                          className={`p-3 rounded-xl border ${
                            box.val === 'CRASH!'
                              ? 'border-rose-500 bg-rose-500/10 text-rose-500'
                              : subCardBg
                          }`}
                        >
                          <div className="text-[11px] font-bold text-blue-600 dark:text-blue-400 truncate">
                            {box.name}
                          </div>
                          <div className="text-sm font-extrabold mt-1 truncate">{box.val}</div>
                          <div className={`text-[10px] mt-0.5 ${mutedText}`}>{box.type}</div>
                        </div>
                      ));
                    })()}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}