'use client';

import { useId, useRef, useState } from 'react';
import { makeId, moveItem, speakText } from '@/lib/lesson-content';
import useDragSort from '@/components/material-builder/useDragSort';
import { quote, useConfirm } from '@/components/material-builder/ConfirmDialog';
import MediaPickerModal from '@/components/media/MediaPickerModal';
import { toMediaBlock } from '@/lib/media';

const MAX_AUDIO_BYTES = 4 * 1024 * 1024;

function readFileAsDataUrl(file, onDone) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => onDone(String(reader.result ?? ''));
  reader.readAsDataURL(file);
}

function AddRowButton({ label, onClick }) {
  return (
    <button type="button" className="btn btn-sm btn-outline-secondary align-self-start" onClick={onClick}>
      <i className="fa-solid fa-plus me-1" aria-hidden="true"></i>
      {label}
    </button>
  );
}

/** Trash button that always asks for confirmation and says what will be deleted. */
function RemoveButton({ label, onClick, disabled = false, confirmTitle, confirmMessage, confirmDetail }) {
  const confirm = useConfirm();

  async function handleClick() {
    const ok = await confirm({
      title: confirmTitle ?? 'Delete item?',
      message: confirmMessage ?? label,
      detail: confirmDetail,
    });
    if (ok) onClick();
  }

  return (
    <button
      type="button"
      className="flow-mb-icon-button danger"
      onClick={handleClick}
      disabled={disabled}
      aria-label={label}
      title={label}
    >
      <i className="fa-solid fa-trash-can" aria-hidden="true"></i>
    </button>
  );
}

function DragHandle({ props, label = 'Drag to reorder' }) {
  return (
    <span className="flow-mb-drag-handle" {...props} title={label} aria-label={label} role="button" tabIndex={-1}>
      <i className="fa-solid fa-grip-vertical" aria-hidden="true"></i>
    </span>
  );
}

/**
 * Generic list of rows with inputs, drag & drop reordering and remove buttons.
 * fields: [{ key, placeholder, kind: 'input' | 'select' | 'textarea', options, grow }]
 */
function RowList({ items = [], onChange, fields, addLabel, createRow, minRows = 0, numbered = false, itemName }) {
  const drag = useDragSort((from, to) => onChange(moveItem(items, from, to)));
  const name = itemName ?? String(addLabel ?? 'item').replace(/^Add\s+/i, '');

  function describe(row) {
    return fields
      .filter((field) => field.kind !== 'select')
      .map((field) => String(row[field.key] ?? '').trim())
      .filter(Boolean)
      .join(' — ');
  }

  function patchRow(id, patch) {
    onChange(items.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }

  return (
    <div className="flow-editor-rows">
      {items.map((row, index) => (
        <div
          className={`flow-editor-row ${drag.itemClass(index)}`}
          key={row.id}
          {...drag.itemProps(index)}
        >
          <DragHandle props={drag.handleProps(index)} />
          {numbered && <span className="flow-exercise-number small-number">{index + 1}</span>}
          {fields.map((field) => {
            const value = row[field.key];
            if (field.kind === 'select') {
              return (
                <select
                  key={field.key}
                  className="form-select form-select-sm flow-editor-select"
                  value={String(value)}
                  onChange={(event) => patchRow(row.id, { [field.key]: field.parse ? field.parse(event.target.value) : event.target.value })}
                  aria-label={field.placeholder}
                >
                  {field.options.map((option) => (
                    <option key={String(option.value)} value={String(option.value)}>{option.label}</option>
                  ))}
                </select>
              );
            }
            return (
              <input
                key={field.key}
                className="form-control form-control-sm"
                value={value ?? ''}
                onChange={(event) => patchRow(row.id, { [field.key]: event.target.value })}
                placeholder={field.placeholder}
                aria-label={field.placeholder}
              />
            );
          })}
          <RemoveButton
            label={`Delete ${name}`}
            confirmTitle={`Delete ${name}?`}
            confirmMessage={`The ${name} ${quote(describe(row), `#${index + 1} (empty)`)} will be deleted.`}
            disabled={items.length <= minRows}
            onClick={() => onChange(items.filter((item) => item.id !== row.id))}
          />
        </div>
      ))}
      <AddRowButton label={addLabel} onClick={() => onChange([...items, createRow()])} />
    </div>
  );
}

function OptionRows({ options = [], correctIndex = 0, onChange }) {
  const groupName = useId();

  function updateOption(index, value) {
    onChange({ options: options.map((option, optionIndex) => (optionIndex === index ? value : option)), correctIndex });
  }

  function removeOption(index) {
    if (options.length <= 2) return;
    const nextOptions = options.filter((_, optionIndex) => optionIndex !== index);
    let nextCorrect = correctIndex;
    if (index === correctIndex) nextCorrect = 0;
    else if (index < correctIndex) nextCorrect = correctIndex - 1;
    onChange({ options: nextOptions, correctIndex: nextCorrect });
  }

  return (
    <div className="flow-option-editor">
      {options.map((option, index) => (
        <div className={`flow-option-row ${correctIndex === index ? 'is-correct' : ''}`} key={index}>
          <input
            className="form-check-input"
            type="radio"
            name={groupName}
            checked={correctIndex === index}
            onChange={() => onChange({ options, correctIndex: index })}
            aria-label={`Mark option ${index + 1} as correct`}
          />
          <input
            className="form-control form-control-sm"
            value={option}
            onChange={(event) => updateOption(index, event.target.value)}
            placeholder={`Option ${index + 1}`}
          />
          {correctIndex === index && <span className="flow-option-correct-tag">Correct</span>}
          <RemoveButton
            label={`Delete option ${index + 1}`}
            confirmTitle="Delete answer option?"
            confirmMessage={`The option ${quote(option, `#${index + 1} (empty)`)} will be deleted.`}
            confirmDetail={correctIndex === index ? 'This is the correct answer. The first option will become correct.' : undefined}
            onClick={() => removeOption(index)}
            disabled={options.length <= 2}
          />
        </div>
      ))}
      <button
        type="button"
        className="btn btn-sm btn-link text-decoration-none align-self-start px-0"
        onClick={() => onChange({ options: [...options, ''], correctIndex })}
      >
        <i className="fa-solid fa-plus me-1" aria-hidden="true"></i>
        Add option
      </button>
    </div>
  );
}

function QuestionsEditor({ questions = [], onChange }) {
  const drag = useDragSort((from, to) => onChange(moveItem(questions, from, to)));

  return (
    <div className="d-flex flex-column gap-3">
      {questions.map((question, questionIndex) => (
        <div
          className={`flow-editor-question ${drag.itemClass(questionIndex)}`}
          key={question.id}
          {...drag.itemProps(questionIndex)}
        >
          <div className="d-flex gap-2 align-items-center">
            <DragHandle props={drag.handleProps(questionIndex)} />
            <span className="flow-exercise-number small-number">{questionIndex + 1}</span>
            <input
              className="form-control form-control-sm"
              value={question.prompt}
              onChange={(event) => onChange(questions.map((item) => (item.id === question.id ? { ...item, prompt: event.target.value } : item)))}
              placeholder="Question"
              aria-label={`Question ${questionIndex + 1}`}
            />
            <RemoveButton
              label="Delete question"
              confirmTitle="Delete question?"
              confirmMessage={`Question ${questionIndex + 1} ${quote(question.prompt, '(empty)')} will be deleted.`}
              confirmDetail={`All ${question.options?.length ?? 0} answer options of this question will be deleted too.`}
              onClick={() => onChange(questions.filter((item) => item.id !== question.id))}
            />
          </div>
          <OptionRows
            options={question.options}
            correctIndex={question.correctIndex}
            onChange={(patch) => onChange(questions.map((item) => (item.id === question.id ? { ...item, ...patch } : item)))}
          />
        </div>
      ))}
      <AddRowButton
        label="Add question"
        onClick={() => onChange([...questions, { id: makeId('question'), prompt: '', options: ['', ''], correctIndex: 0 }])}
      />
    </div>
  );
}

function AudioUpload({ exercise, onChange }) {
  const confirm = useConfirm();
  const inputRef = useRef(null);
  const [over, setOver] = useState(false);
  const [error, setError] = useState('');

  function accept(file) {
    if (!file) return;
    if (!file.type.startsWith('audio/')) {
      setError('Choose an audio file (MP3, WAV, M4A or OGG).');
      return;
    }
    if (file.size > MAX_AUDIO_BYTES) {
      setError('The file is larger than 4 MB. Compress it or use a shorter clip.');
      return;
    }
    setError('');
    readFileAsDataUrl(file, (dataUrl) => onChange({ audioDataUrl: dataUrl, audioName: file.name }));
  }

  if (exercise.audioDataUrl) {
    return (
      <div className="flow-mb-audio-file">
        <div className="d-flex align-items-center gap-2 mb-2">
          <span className="flow-mb-audio-icon"><i className="fa-solid fa-file-audio" aria-hidden="true"></i></span>
          <span className="fw-semibold small text-truncate flex-grow-1">{exercise.audioName || 'Audio file'}</span>
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => inputRef.current?.click()}>Replace</button>
          <button
            type="button"
            className="btn btn-sm btn-outline-danger"
            onClick={async () => {
              const ok = await confirm({
                title: 'Delete audio?',
                message: `The audio file ${quote(exercise.audioName, '')} will be removed from this exercise.`,
                detail: 'Students will hear the transcript read by the browser instead, if there is one.',
              });
              if (ok) onChange({ audioDataUrl: '', audioName: '' });
            }}
          >
            Delete
          </button>
        </div>
        <audio controls src={exercise.audioDataUrl} className="w-100" />
        <input ref={inputRef} type="file" accept="audio/*" hidden onChange={(event) => accept(event.target.files?.[0])} />
      </div>
    );
  }

  return (
    <div>
      <button
        type="button"
        className={`flow-mb-dropzone ${over ? 'over' : ''}`}
        onClick={() => inputRef.current?.click()}
        onDragOver={(event) => { event.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setOver(false);
          accept(event.dataTransfer.files?.[0]);
        }}
      >
        <i className="fa-solid fa-cloud-arrow-up" aria-hidden="true"></i>
        <span className="fw-semibold">Drop an audio file here or click to upload</span>
        <span className="small text-secondary">MP3, WAV, M4A or OGG up to 4 MB</span>
      </button>
      <input ref={inputRef} type="file" accept="audio/*" hidden onChange={(event) => accept(event.target.files?.[0])} />
      {error && <div className="text-danger small mt-2">{error}</div>}
    </div>
  );
}

function TextArea({ label, value, onChange, rows = 5, placeholder, showCount = false }) {
  const id = useId();
  const words = String(value ?? '').split(/\s+/).filter(Boolean).length;
  return (
    <div>
      <div className="d-flex justify-content-between align-items-end">
        <label className="flow-label" htmlFor={id}>{label}</label>
        {showCount && <span className="flow-mb-counter">{words} words</span>}
      </div>
      <textarea
        id={id}
        className="form-control"
        rows={rows}
        value={value ?? ''}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
      />
    </div>
  );
}

function TranslationsEditor({ exercise, onChange }) {
  return (
    <div>
      <div className="flow-label mt-3">Word translations</div>
      <p className="text-secondary small mb-2">
        Students can select any word in the text. Add translations for the words you want to explain.
      </p>
      <RowList
        items={exercise.translations ?? []}
        onChange={(translations) => onChange({ translations })}
        fields={[
          { key: 'word', placeholder: 'English word' },
          { key: 'translation', placeholder: 'Translation' },
        ]}
        addLabel="Add translation"
        createRow={() => ({ id: makeId('translation'), word: '', translation: '' })}
      />
    </div>
  );
}

/** Picture of one word: an empty slot opens the Media Library picker, a filled one shows the thumbnail. */
function WordImageSlot({ image, word, onPick, onRemove }) {
  const confirm = useConfirm();
  const label = word ? `"${word}"` : 'this word';

  async function remove() {
    const ok = await confirm({
      title: 'Remove image?',
      message: `The image of ${label} will be removed from this word.`,
      detail: 'Other materials and your Media Library are not affected.',
      confirmLabel: 'Remove',
    });
    if (ok) onRemove();
  }

  if (!image?.url) {
    return (
      <button type="button" className="flow-word-image-slot empty" onClick={onPick} title="Add image" aria-label={`Add image for ${label}`}>
        <i className="fa-solid fa-image" aria-hidden="true"></i>
        <span>Image</span>
      </button>
    );
  }

  return (
    <div className="flow-word-image-slot">
      <button type="button" className="flow-word-image-thumb" onClick={onPick} title="Replace image" aria-label={`Replace image for ${label}`}>
        <img src={image.thumbnailUrl || image.url} alt={image.alt || word || ''} />
      </button>
      <button type="button" className="flow-word-image-remove" onClick={remove} title="Remove image" aria-label={`Remove image for ${label}`}>
        <i className="fa-solid fa-xmark" aria-hidden="true"></i>
      </button>
    </div>
  );
}

function WordsEditor({ exercise, onChange }) {
  const words = exercise.words ?? [];
  const drag = useDragSort((from, to) => onChange({ words: moveItem(words, from, to) }));
  const [pickerFor, setPickerFor] = useState(null); // id of the word that gets a picture

  function patchWord(id, patch) {
    onChange({ words: words.map((row) => (row.id === id ? { ...row, ...patch } : row)) });
  }

  function pick(asset) {
    const row = words.find((item) => item.id === pickerFor);
    if (row) patchWord(row.id, { image: toMediaBlock(asset, row.image ? { ...row.image, alt: row.word || row.image.alt } : { alt: row.word }) });
    setPickerFor(null);
  }

  const fields = [
    { key: 'word', placeholder: 'Word or phrase' },
    { key: 'pronunciation', placeholder: 'Transcription, e.g. /ˈsiːkwəl/' },
    { key: 'meaning', placeholder: 'Meaning / explanation' },
    { key: 'translation', placeholder: 'Translation' },
  ];

  return (
    <div className="flow-editor-rows">
      {words.map((row, index) => (
        <div className={`flow-editor-row flow-word-editor-row ${drag.itemClass(index)}`} key={row.id} {...drag.itemProps(index)}>
          <DragHandle props={drag.handleProps(index)} />
          <WordImageSlot
            image={row.image}
            word={row.word}
            onPick={() => setPickerFor(row.id)}
            onRemove={() => {
              const { image, ...rest } = row;
              onChange({ words: words.map((item) => (item.id === row.id ? rest : item)) });
            }}
          />
          <div className="flow-word-editor-fields">
            {fields.map((field) => (
              <input
                key={field.key}
                className="form-control form-control-sm"
                value={row[field.key] ?? ''}
                onChange={(event) => patchWord(row.id, { [field.key]: event.target.value })}
                placeholder={field.placeholder}
                aria-label={field.placeholder}
              />
            ))}
          </div>
          <RemoveButton
            label="Delete word"
            confirmTitle="Delete word?"
            confirmMessage={`The word ${quote([row.word, row.meaning].map((v) => String(v ?? '').trim()).filter(Boolean).join(' — '), `#${index + 1} (empty)`)} will be deleted.`}
            onClick={() => onChange({ words: words.filter((item) => item.id !== row.id) })}
          />
        </div>
      ))}
      <AddRowButton label="Add word" onClick={() => onChange({ words: [...words, { id: makeId('word'), word: '', meaning: '', translation: '', pronunciation: '' }] })} />
      <p className="text-secondary small mb-0">
        Pictures appear next to the words and are used in the picture game, where the student names the word from its picture.
      </p>
      {pickerFor && (
        <div onClick={(event) => event.stopPropagation()}>
          <MediaPickerModal kind="image" title="Image for the word" onPick={pick} onClose={() => setPickerFor(null)} />
        </div>
      )}
    </div>
  );
}

function PairsEditor({ exercise, onChange }) {
  return (
    <div>
      <p className="text-secondary small mb-2">
        Each card shows a question mark. When the student taps it, the card turns over and shows the question or topic to talk about.
      </p>
      <RowList
        items={exercise.cards ?? []}
        onChange={(cards) => onChange({ cards })}
        numbered
        fields={[{ key: 'text', placeholder: 'Question or topic, for example: Talk about your favourite game' }]}
        addLabel="Add card"
        itemName="card"
        createRow={() => ({ id: makeId('card'), text: '' })}
      />
    </div>
  );
}

function MatchingEditor({ exercise, onChange }) {
  return (
    <div>
      <div className="d-flex flow-mb-columns-head">
        <span>Left column</span>
        <span>Right column (correct match)</span>
      </div>
      <RowList
        items={exercise.pairs ?? []}
        onChange={(pairs) => onChange({ pairs })}
        fields={[
          { key: 'left', placeholder: 'Item' },
          { key: 'right', placeholder: 'Matching item' },
        ]}
        addLabel="Add pair"
        createRow={() => ({ id: makeId('pair'), left: '', right: '' })}
      />
      <p className="text-secondary small mt-2 mb-0">The right column is shuffled for the student.</p>
    </div>
  );
}

function StoryEditor({ exercise, onChange }) {
  return (
    <div>
      <TextArea
        label="Story text"
        value={exercise.text}
        onChange={(text) => onChange({ text })}
        rows={7}
        placeholder="Paste the news story here."
        showCount
      />
      <TranslationsEditor exercise={exercise} onChange={onChange} />
    </div>
  );
}

function ReadingEditor({ exercise, onChange }) {
  return (
    <div>
      <TextArea
        label="Reading text"
        value={exercise.text}
        onChange={(text) => onChange({ text })}
        rows={8}
        placeholder="Paste or write the text here."
        showCount
      />
      <TranslationsEditor exercise={exercise} onChange={onChange} />
      <div className="flow-label mt-4">Questions</div>
      <QuestionsEditor questions={exercise.questions ?? []} onChange={(questions) => onChange({ questions })} />
    </div>
  );
}

function TrueFalseEditor({ exercise, onChange }) {
  return (
    <RowList
      items={exercise.statements ?? []}
      onChange={(statements) => onChange({ statements })}
      numbered
      fields={[
        { key: 'text', placeholder: 'Statement' },
        {
          key: 'answer',
          kind: 'select',
          placeholder: 'Correct answer',
          parse: (value) => value === 'true',
          options: [{ value: true, label: 'True' }, { value: false, label: 'False' }],
        },
      ]}
      addLabel="Add statement"
      createRow={() => ({ id: makeId('statement'), text: '', answer: true })}
    />
  );
}

function ChoiceEditor({ exercise, onChange }) {
  return <QuestionsEditor questions={exercise.questions ?? []} onChange={(questions) => onChange({ questions })} />;
}

function ListeningEditor({ exercise, onChange }) {
  return (
    <div>
      <div className="flow-label">Audio</div>
      <AudioUpload exercise={exercise} onChange={onChange} />
      <div className="mt-3">
        <TextArea
          label="Transcript (read aloud by the browser when no file is uploaded)"
          value={exercise.transcript}
          onChange={(transcript) => onChange({ transcript })}
          rows={4}
          placeholder="Paste the dialogue or transcript here."
        />
        {!exercise.audioDataUrl && exercise.transcript && (
          <button type="button" className="btn btn-sm btn-link text-decoration-none px-0 mt-1" onClick={() => speakText(exercise.transcript)}>
            <i className="fa-solid fa-play me-1" aria-hidden="true"></i>
            Listen to the transcript
          </button>
        )}
      </div>
      <div className="flow-label mt-4">Questions</div>
      <QuestionsEditor questions={exercise.questions ?? []} onChange={(questions) => onChange({ questions })} />
    </div>
  );
}

function InlineChoiceEditor({ exercise, onChange }) {
  const items = exercise.items ?? [];
  const drag = useDragSort((from, to) => onChange({ items: moveItem(items, from, to) }));
  return (
    <div className="flow-editor-rows">
      <p className="text-secondary small mb-0">Write <code>___</code> where the student chooses the option.</p>
      {items.map((item, index) => (
        <div className={`flow-editor-question ${drag.itemClass(index)}`} key={item.id} {...drag.itemProps(index)}>
          <div className="d-flex gap-2 align-items-center">
            <DragHandle props={drag.handleProps(index)} />
            <span className="flow-exercise-number small-number">{index + 1}</span>
            <input
              className="form-control form-control-sm"
              value={item.sentence}
              onChange={(event) => onChange({ items: items.map((row) => (row.id === item.id ? { ...row, sentence: event.target.value } : row)) })}
              placeholder="Sentence with ___ for the gap"
            />
            <RemoveButton
              label="Delete sentence"
              confirmTitle="Delete sentence?"
              confirmMessage={`Sentence ${index + 1} ${quote(item.sentence, '(empty)')} will be deleted.`}
              confirmDetail="Its answer options will be deleted too."
              onClick={() => onChange({ items: items.filter((row) => row.id !== item.id) })}
            />
          </div>
          <OptionRows
            options={item.options}
            correctIndex={item.correctIndex}
            onChange={(patch) => onChange({ items: items.map((row) => (row.id === item.id ? { ...row, ...patch } : row)) })}
          />
        </div>
      ))}
      <AddRowButton
        label="Add sentence"
        onClick={() => onChange({ items: [...items, { id: makeId('item'), sentence: '', options: ['', ''], correctIndex: 0 }] })}
      />
    </div>
  );
}

function GapsEditor({ exercise, onChange }) {
  return (
    <div>
      <p className="text-secondary small mb-2">
        Write <code>___</code> for the gap. Separate alternative answers with <code>|</code>, for example <code>has not played|hasn&apos;t played</code>.
      </p>
      <RowList
        items={exercise.items ?? []}
        onChange={(items) => onChange({ items })}
        numbered
        fields={[
          { key: 'sentence', placeholder: 'Sentence with ___ for the gap' },
          { key: 'answer', placeholder: 'Answer' },
        ]}
        addLabel="Add sentence"
        createRow={() => ({ id: makeId('item'), sentence: '', answer: '' })}
      />
    </div>
  );
}

function WordOrderEditor({ exercise, onChange }) {
  return (
    <div>
      <p className="text-secondary small mb-2">Write the correct sentence. The words are shuffled for the student.</p>
      <RowList
        items={exercise.items ?? []}
        onChange={(items) => onChange({ items })}
        numbered
        fields={[{ key: 'sentence', placeholder: 'Correct sentence' }]}
        addLabel="Add sentence"
        createRow={() => ({ id: makeId('item'), sentence: '' })}
      />
    </div>
  );
}

function SchemeEditor({ exercise, onChange }) {
  return (
    <TextArea
      label="Scheme text"
      value={exercise.body}
      onChange={(body) => onChange({ body })}
      rows={9}
      placeholder="Explain the grammar rule and give examples."
    />
  );
}

function SpeakingEditor({ exercise, onChange }) {
  const tips = (exercise.tips ?? []).map((text, index) => ({ id: `tip-${index}`, text }));
  return (
    <div>
      <TextArea
        label="Speaking task"
        value={exercise.prompt}
        onChange={(prompt) => onChange({ prompt })}
        rows={3}
        placeholder="What should the student talk about?"
      />
      <div className="flow-label mt-3">Tips for the student</div>
      <RowList
        items={tips}
        onChange={(rows) => onChange({ tips: rows.map((row) => row.text) })}
        fields={[{ key: 'text', placeholder: 'Tip, useful phrase or question' }]}
        addLabel="Add tip"
        createRow={() => ({ id: makeId('tip'), text: '' })}
      />
    </div>
  );
}

function WritingEditor({ exercise, onChange }) {
  return (
    <div className="d-flex flex-column gap-3">
      <TextArea
        label="Writing task"
        value={exercise.prompt}
        onChange={(prompt) => onChange({ prompt })}
        rows={3}
        placeholder="What should the student write?"
      />
      <TextArea
        label="Model answer (optional, shown after the student submits)"
        value={exercise.sample}
        onChange={(sample) => onChange({ sample })}
        rows={4}
        placeholder="An example answer."
        showCount
      />
    </div>
  );
}

const EDITORS = {
  words: WordsEditor,
  pairs: PairsEditor,
  matching: MatchingEditor,
  story: StoryEditor,
  reading: ReadingEditor,
  trueFalse: TrueFalseEditor,
  choice: ChoiceEditor,
  listening: ListeningEditor,
  scheme: SchemeEditor,
  inlineChoice: InlineChoiceEditor,
  gaps: GapsEditor,
  wordOrder: WordOrderEditor,
  speaking: SpeakingEditor,
  writing: WritingEditor,
};

export default function ExerciseEditor({ exercise, onChange }) {
  const Editor = EDITORS[exercise.type];
  if (!Editor) return <div className="text-secondary small">This exercise type has no editor.</div>;
  return <Editor exercise={exercise} onChange={onChange} />;
}
