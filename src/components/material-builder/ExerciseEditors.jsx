'use client';

import { useId, useRef, useState } from 'react';
import { makeId, moveItem, speakText } from '@/lib/lesson-content';
import useDragSort from '@/components/material-builder/useDragSort';
import { quote, useConfirm } from '@/components/material-builder/ConfirmDialog';
import MediaPickerModal from '@/components/media/MediaPickerModal';
import { toMediaBlock } from '@/lib/media';
import { useI18n } from '@/components/I18nProvider';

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
  const { t } = useI18n();
  const confirm = useConfirm();

  async function handleClick() {
    const ok = await confirm({
      title: confirmTitle ?? t('mb.deleteItemQ'),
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

function DragHandle({ props, label: labelProp }) {
  const { t } = useI18n();
  const label = labelProp ?? t('mb.drag');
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
  const { t } = useI18n();
  const drag = useDragSort((from, to) => onChange(moveItem(items, from, to)));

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
            label={t('mb.deleteRow')}
            confirmTitle={t('mb.deleteItemQ')}
            confirmMessage={t('mb.rowWillDelete', { item: quote(describe(row), t('mb.emptyN', { n: index + 1 })) })}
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
  const { t } = useI18n();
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
            aria-label={t('mb.markCorrect', { n: index + 1 })}
          />
          <input
            className="form-control form-control-sm"
            value={option}
            onChange={(event) => updateOption(index, event.target.value)}
            placeholder={t('mb.optionN', { n: index + 1 })}
          />
          {correctIndex === index && <span className="flow-option-correct-tag">{t('mb.correct')}</span>}
          <RemoveButton
            label={t('mb.deleteOptionN', { n: index + 1 })}
            confirmTitle={t('mb.deleteOptionQ')}
            confirmMessage={t('mb.optionWillDelete', { item: quote(option, t('mb.emptyN', { n: index + 1 })) })}
            confirmDetail={correctIndex === index ? t('mb.correctOptionNote') : undefined}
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
        {t('mb.addOption')}
      </button>
    </div>
  );
}

function QuestionsEditor({ questions = [], onChange }) {
  const { t } = useI18n();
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
              placeholder={t('mb.question')}
              aria-label={t('mb.questionN', { n: questionIndex + 1 })}
            />
            <RemoveButton
              label={t('mb.deleteQuestion')}
              confirmTitle={t('mb.deleteQuestionQ')}
              confirmMessage={t('mb.questionWillDelete', { n: questionIndex + 1, item: quote(question.prompt, t('mb.emptyParen')) })}
              confirmDetail={t('mb.questionOptionsToo', { n: question.options?.length ?? 0 })}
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
        label={t('mb.addQuestion')}
        onClick={() => onChange([...questions, { id: makeId('question'), prompt: '', options: ['', ''], correctIndex: 0 }])}
      />
    </div>
  );
}

function AudioUpload({ exercise, onChange }) {
  const { t } = useI18n();
  const confirm = useConfirm();
  const inputRef = useRef(null);
  const [over, setOver] = useState(false);
  const [error, setError] = useState('');

  function accept(file) {
    if (!file) return;
    if (!file.type.startsWith('audio/')) {
      setError(t('mb.audioType'));
      return;
    }
    if (file.size > MAX_AUDIO_BYTES) {
      setError(t('mb.audioSize'));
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
          <span className="fw-semibold small text-truncate flex-grow-1">{exercise.audioName || t('ex.sum.audioFile')}</span>
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => inputRef.current?.click()}>{t('mb.replace')}</button>
          <button
            type="button"
            className="btn btn-sm btn-outline-danger"
            onClick={async () => {
              const ok = await confirm({
                title: t('mb.deleteAudioQ'),
                message: t('mb.audioWillRemove', { item: quote(exercise.audioName, '') }),
                detail: t('mb.audioRemoveDetail'),
              });
              if (ok) onChange({ audioDataUrl: '', audioName: '' });
            }}
          >
            {t('common.delete')}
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
        <span className="fw-semibold">{t('mb.dropAudio')}</span>
        <span className="small text-secondary">{t('mb.audioFormats')}</span>
      </button>
      <input ref={inputRef} type="file" accept="audio/*" hidden onChange={(event) => accept(event.target.files?.[0])} />
      {error && <div className="text-danger small mt-2">{error}</div>}
    </div>
  );
}

function TextArea({ label, value, onChange, rows = 5, placeholder, showCount = false }) {
  const { t } = useI18n();
  const id = useId();
  const words = String(value ?? '').split(/\s+/).filter(Boolean).length;
  return (
    <div>
      <div className="d-flex justify-content-between align-items-end">
        <label className="flow-label" htmlFor={id}>{label}</label>
        {showCount && <span className="flow-mb-counter">{t('ex.count.word', { count: words })}</span>}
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
  const { t } = useI18n();
  return (
    <div>
      <div className="flow-label mt-3">{t('mb.wordTranslations')}</div>
      <p className="text-secondary small mb-2">
        {t('mb.translationsHint')}
      </p>
      <RowList
        items={exercise.translations ?? []}
        onChange={(translations) => onChange({ translations })}
        fields={[
          { key: 'word', placeholder: t('mb.englishWord') },
          { key: 'translation', placeholder: t('mb.translation') },
        ]}
        addLabel={t('mb.addTranslation')}
        createRow={() => ({ id: makeId('translation'), word: '', translation: '' })}
      />
    </div>
  );
}

/** Picture of one word: an empty slot opens the Media Library picker, a filled one shows the thumbnail. */
function WordImageSlot({ image, word, onPick, onRemove }) {
  const { t } = useI18n();
  const confirm = useConfirm();
  const label = word ? `"${word}"` : 'this word';

  async function remove() {
    const ok = await confirm({
      title: t('mb.removeImageQ'),
      message: t('mb.imageWillRemove', { item: label }),
      detail: t('mb.imageRemoveDetail'),
      confirmLabel: t('mb.remove'),
    });
    if (ok) onRemove();
  }

  if (!image?.url) {
    return (
      <button type="button" className="flow-word-image-slot empty" onClick={onPick} title={t('mb.addImage')} aria-label={t('mb.addImageFor', { item: label })}>
        <i className="fa-solid fa-image" aria-hidden="true"></i>
        <span>{t('mat.type.image')}</span>
      </button>
    );
  }

  return (
    <div className="flow-word-image-slot">
      <button type="button" className="flow-word-image-thumb" onClick={onPick} title={t('mb.replaceImage')} aria-label={t('mb.replaceImageFor', { item: label })}>
        <img src={image.thumbnailUrl || image.url} alt={image.alt || word || ''} />
      </button>
      <button type="button" className="flow-word-image-remove" onClick={remove} title={t('mb.removeImage')} aria-label={t('mb.removeImageFor', { item: label })}>
        <i className="fa-solid fa-xmark" aria-hidden="true"></i>
      </button>
    </div>
  );
}

function WordsEditor({ exercise, onChange }) {
  const { t } = useI18n();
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
    { key: 'word', placeholder: t('mb.wordOrPhrase') },
    { key: 'pronunciation', placeholder: t('mb.transcription') },
    { key: 'meaning', placeholder: t('mb.meaning') },
    { key: 'translation', placeholder: t('mb.translation') },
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
            label={t('mb.deleteWord')}
            confirmTitle={t('mb.deleteWordQ')}
            confirmMessage={t('mb.wordWillDelete', { item: quote([row.word, row.meaning].map((v) => String(v ?? '').trim()).filter(Boolean).join(' — '), t('mb.emptyN', { n: index + 1 })) })}
            onClick={() => onChange({ words: words.filter((item) => item.id !== row.id) })}
          />
        </div>
      ))}
      <AddRowButton label={t('mb.addWord')} onClick={() => onChange({ words: [...words, { id: makeId('word'), word: '', meaning: '', translation: '', pronunciation: '' }] })} />
      <p className="text-secondary small mb-0">
        {t('mb.picturesHint')}
      </p>
      {pickerFor && (
        <div onClick={(event) => event.stopPropagation()}>
          <MediaPickerModal kind="image" title={t('mb.imageForWord')} onPick={pick} onClose={() => setPickerFor(null)} />
        </div>
      )}
    </div>
  );
}

function PairsEditor({ exercise, onChange }) {
  const { t } = useI18n();
  return (
    <div>
      <p className="text-secondary small mb-2">
        {t('mb.cardsHint')}
      </p>
      <RowList
        items={exercise.cards ?? []}
        onChange={(cards) => onChange({ cards })}
        numbered
        fields={[{ key: 'text', placeholder: t('mb.cardPh') }]}
        addLabel={t('mb.addCard')}
        itemName="card"
        createRow={() => ({ id: makeId('card'), text: '' })}
      />
    </div>
  );
}

function MatchingEditor({ exercise, onChange }) {
  const { t } = useI18n();
  return (
    <div>
      <div className="d-flex flow-mb-columns-head">
        <span>{t('mb.leftColumn')}</span>
        <span>{t('mb.rightColumn')}</span>
      </div>
      <RowList
        items={exercise.pairs ?? []}
        onChange={(pairs) => onChange({ pairs })}
        fields={[
          { key: 'left', placeholder: t('mb.item') },
          { key: 'right', placeholder: t('mb.matchingItem') },
        ]}
        addLabel={t('mb.addPair')}
        createRow={() => ({ id: makeId('pair'), left: '', right: '' })}
      />
      <p className="text-secondary small mt-2 mb-0">{t('mb.rightShuffled')}</p>
    </div>
  );
}

function StoryEditor({ exercise, onChange }) {
  const { t } = useI18n();
  return (
    <div>
      <TextArea
        label={t('mb.storyText')}
        value={exercise.text}
        onChange={(text) => onChange({ text })}
        rows={7}
        placeholder={t('mb.storyPh')}
        showCount
      />
      <TranslationsEditor exercise={exercise} onChange={onChange} />
    </div>
  );
}

function ReadingEditor({ exercise, onChange }) {
  const { t } = useI18n();
  return (
    <div>
      <TextArea
        label={t('mb.readingText')}
        value={exercise.text}
        onChange={(text) => onChange({ text })}
        rows={8}
        placeholder={t('mb.readingPh')}
        showCount
      />
      <TranslationsEditor exercise={exercise} onChange={onChange} />
      <div className="flow-label mt-4">{t('mb.questions')}</div>
      <QuestionsEditor questions={exercise.questions ?? []} onChange={(questions) => onChange({ questions })} />
    </div>
  );
}

function TrueFalseEditor({ exercise, onChange }) {
  const { t } = useI18n();
  return (
    <RowList
      items={exercise.statements ?? []}
      onChange={(statements) => onChange({ statements })}
      numbered
      fields={[
        { key: 'text', placeholder: t('mb.statement') },
        {
          key: 'answer',
          kind: 'select',
          placeholder: t('mb.correctAnswer'),
          parse: (value) => value === 'true',
          options: [{ value: true, label: t('mb.true') }, { value: false, label: t('mb.false') }],
        },
      ]}
      addLabel={t('mb.addStatement')}
      createRow={() => ({ id: makeId('statement'), text: '', answer: true })}
    />
  );
}

function ChoiceEditor({ exercise, onChange }) {
  return <QuestionsEditor questions={exercise.questions ?? []} onChange={(questions) => onChange({ questions })} />;
}

function ListeningEditor({ exercise, onChange }) {
  const { t } = useI18n();
  return (
    <div>
      <div className="flow-label">{t('mat.type.audio')}</div>
      <AudioUpload exercise={exercise} onChange={onChange} />
      <div className="mt-3">
        <TextArea
          label={t('mb.transcriptLabel')}
          value={exercise.transcript}
          onChange={(transcript) => onChange({ transcript })}
          rows={4}
          placeholder={t('mb.transcriptPh')}
        />
        {!exercise.audioDataUrl && exercise.transcript && (
          <button type="button" className="btn btn-sm btn-link text-decoration-none px-0 mt-1" onClick={() => speakText(exercise.transcript)}>
            <i className="fa-solid fa-play me-1" aria-hidden="true"></i>
            {t('mb.listenTranscript')}
          </button>
        )}
      </div>
      <div className="flow-label mt-4">{t('mb.questions')}</div>
      <QuestionsEditor questions={exercise.questions ?? []} onChange={(questions) => onChange({ questions })} />
    </div>
  );
}

function InlineChoiceEditor({ exercise, onChange }) {
  const { t } = useI18n();
  const items = exercise.items ?? [];
  const drag = useDragSort((from, to) => onChange({ items: moveItem(items, from, to) }));
  return (
    <div className="flow-editor-rows">
      <p className="text-secondary small mb-0">{t('mb.inlineHintBefore')} <code>___</code> {t('mb.inlineHintAfter')}</p>
      {items.map((item, index) => (
        <div className={`flow-editor-question ${drag.itemClass(index)}`} key={item.id} {...drag.itemProps(index)}>
          <div className="d-flex gap-2 align-items-center">
            <DragHandle props={drag.handleProps(index)} />
            <span className="flow-exercise-number small-number">{index + 1}</span>
            <input
              className="form-control form-control-sm"
              value={item.sentence}
              onChange={(event) => onChange({ items: items.map((row) => (row.id === item.id ? { ...row, sentence: event.target.value } : row)) })}
              placeholder={t('mb.sentenceGapPh')}
            />
            <RemoveButton
              label={t('mb.deleteSentence')}
              confirmTitle={t('mb.deleteSentenceQ')}
              confirmMessage={t('mb.sentenceWillDelete', { n: index + 1, item: quote(item.sentence, t('mb.emptyParen')) })}
              confirmDetail={t('mb.sentenceOptionsToo')}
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
        label={t('mb.addSentence')}
        onClick={() => onChange({ items: [...items, { id: makeId('item'), sentence: '', options: ['', ''], correctIndex: 0 }] })}
      />
    </div>
  );
}

function GapsEditor({ exercise, onChange }) {
  const { t } = useI18n();
  return (
    <div>
      <p className="text-secondary small mb-2">
        {t('mb.gapsHint1')} <code>___</code>{t('mb.gapsHint2')} <code>|</code>{t('mb.gapsHint3')} <code>has not played|hasn&apos;t played</code>.
      </p>
      <RowList
        items={exercise.items ?? []}
        onChange={(items) => onChange({ items })}
        numbered
        fields={[
          { key: 'sentence', placeholder: t('mb.sentenceGapPh') },
          { key: 'answer', placeholder: t('mb.answer') },
        ]}
        addLabel={t('mb.addSentence')}
        createRow={() => ({ id: makeId('item'), sentence: '', answer: '' })}
      />
    </div>
  );
}

function WordOrderEditor({ exercise, onChange }) {
  const { t } = useI18n();
  return (
    <div>
      <p className="text-secondary small mb-2">{t('mb.wordOrderHint')}</p>
      <RowList
        items={exercise.items ?? []}
        onChange={(items) => onChange({ items })}
        numbered
        fields={[{ key: 'sentence', placeholder: t('mb.correctSentence') }]}
        addLabel={t('mb.addSentence')}
        createRow={() => ({ id: makeId('item'), sentence: '' })}
      />
    </div>
  );
}

function SchemeEditor({ exercise, onChange }) {
  const { t } = useI18n();
  return (
    <TextArea
      label={t('mb.schemeText')}
      value={exercise.body}
      onChange={(body) => onChange({ body })}
      rows={9}
      placeholder={t('mb.schemePh')}
    />
  );
}

function SpeakingEditor({ exercise, onChange }) {
  const { t } = useI18n();
  const tips = (exercise.tips ?? []).map((text, index) => ({ id: `tip-${index}`, text }));
  return (
    <div>
      <TextArea
        label={t('mb.speakingTask')}
        value={exercise.prompt}
        onChange={(prompt) => onChange({ prompt })}
        rows={3}
        placeholder={t('mb.speakingPh')}
      />
      <div className="flow-label mt-3">{t('mb.tips')}</div>
      <RowList
        items={tips}
        onChange={(rows) => onChange({ tips: rows.map((row) => row.text) })}
        fields={[{ key: 'text', placeholder: t('mb.tipPh') }]}
        addLabel={t('mb.addTip')}
        createRow={() => ({ id: makeId('tip'), text: '' })}
      />
    </div>
  );
}

function WritingEditor({ exercise, onChange }) {
  const { t } = useI18n();
  return (
    <div className="d-flex flex-column gap-3">
      <TextArea
        label={t('mb.writingTask')}
        value={exercise.prompt}
        onChange={(prompt) => onChange({ prompt })}
        rows={3}
        placeholder={t('mb.writingPh')}
      />
      <TextArea
        label={t('mb.modelAnswer')}
        value={exercise.sample}
        onChange={(sample) => onChange({ sample })}
        rows={4}
        placeholder={t('mb.modelAnswerPh')}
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
  const { t } = useI18n();
  const Editor = EDITORS[exercise.type];
  if (!Editor) return <div className="text-secondary small">{t('mb.noEditor')}</div>;
  return <Editor exercise={exercise} onChange={onChange} />;
}
