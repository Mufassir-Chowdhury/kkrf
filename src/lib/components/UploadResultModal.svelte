<script>
	import { createEventDispatcher } from 'svelte';
	import readXlsxFile from 'read-excel-file';
	import { writeBatch } from 'firebase/firestore';
	import { db } from '$lib/firebase';
	import { offlineDocRef } from '$lib/yearScope';

	export let show = false;
	export let registrations = [];
	export let year;

	const dispatch = createEventDispatcher();
	const classOptions = ['৪র্থ', '৫ম', '৬ষ্ঠ', '৭ম', '৮ম', '৯ম', '১০ম'];
	const examOptions = [
		{ value: 'first', label: 'First Exam' },
		{ value: 'second', label: 'Second Exam' }
	];

	let selectedClass = '';
	let selectedExam = '';
	let file = null;
	let fileInput;
	let headers = [];
	let selectedRollCol = '';
	let selectedMarkCol = '';
	let parsing = false;
	let previewData = [];
	let missingRolls = [];
	let processing = false;

	$: examLabel = examOptions.find((e) => e.value === selectedExam)?.label || '';
	$: canPreview =
		selectedClass && selectedExam && file && selectedRollCol && selectedMarkCol && !parsing;

	function close() {
		selectedClass = '';
		selectedExam = '';
		file = null;
		if (fileInput) fileInput.value = '';
		headers = [];
		selectedRollCol = '';
		selectedMarkCol = '';
		previewData = [];
		missingRolls = [];
		dispatch('close');
	}

	function guessColumn(candidates) {
		const lower = headers.map((h) =>
			String(h ?? '')
				.trim()
				.toLowerCase()
		);
		const idx = lower.findIndex((h) => candidates.includes(h));
		return idx === -1 ? '' : headers[idx];
	}

	function handleFileChange(event) {
		file = event.target.files?.[0] || null;
		headers = [];
		selectedRollCol = '';
		selectedMarkCol = '';
		if (file) {
			readHeaders(file);
		}
	}

	async function readHeaders(f) {
		try {
			const rows = await readXlsxFile(f);
			if (rows.length > 0) {
				headers = rows[0];
				selectedRollCol = guessColumn(['roll', 'roll no', 'roll number', 'রোল']);
				selectedMarkCol = guessColumn(['mark', 'marks', 'number', 'নম্বর', 'প্রাপ্ত নম্বর']);
			}
		} catch (error) {
			console.error('Error reading headers:', error);
			alert('Error reading Excel file headers.');
		}
	}

	async function handlePreview() {
		if (!selectedClass || !selectedExam) {
			alert('Please select the class and the exam.');
			return;
		}
		if (!file) {
			alert('Please select an Excel file.');
			return;
		}
		if (!selectedRollCol || !selectedMarkCol) {
			alert('Please select Roll and Mark columns.');
			return;
		}

		parsing = true;
		previewData = [];
		missingRolls = [];

		const targetClass = selectedClass;
		const targetField = selectedExam;

		try {
			const rows = await readXlsxFile(file);

			// Find indices
			const rollIndex = headers.indexOf(selectedRollCol);
			const markIndex = headers.indexOf(selectedMarkCol);

			if (rollIndex === -1 || markIndex === -1) {
				alert(`Columns mismatch in file ${file.name}`);
				return;
			}

			// Skip header
			for (let i = 1; i < rows.length; i++) {
				const row = rows[i];
				const roll = row[rollIndex]?.toString().trim();
				const mark = row[markIndex];

				if (!roll) continue;

				// Find in registrations
				const reg = registrations.find((r) => r.roll === roll && r.class === targetClass);

				if (reg) {
					previewData.push({
						id: reg.id,
						roll: roll,
						name: reg.name,
						class: targetClass,
						field: targetField,
						mark: mark
					});
				} else {
					missingRolls.push({
						file: file.name,
						roll: roll,
						class: targetClass
					});
				}
			}
		} catch (error) {
			console.error('Error parsing file:', error);
			alert('Error parsing file.');
		} finally {
			parsing = false;
		}
	}

	async function handleUpload() {
		if (previewData.length === 0) {
			alert('No matching data to upload.');
			return;
		}

		if (!confirm(`Update ${previewData.length} records?`)) return;

		processing = true;
		try {
			// We might have multiple updates for the same doc if both papers are uploaded
			// But since we iterate files sequentially and might have duplicates in previewData
			// Firestore batch limits: 500 ops. We should chunk it.

			const chunks = [];
			const chunkSize = 400; // Safe limit

			// Group by ID to merge updates
			const updatesById = {};
			for (const item of previewData) {
				if (!updatesById[item.id]) {
					updatesById[item.id] = {};
				}
				updatesById[item.id][item.field] = item.mark;
			}

			// Re-calculate totals
			for (const id in updatesById) {
				// Find original reg to get existing marks if not in update
				const reg = registrations.find((r) => r.id === id);
				if (reg) {
					const first =
						updatesById[id].first !== undefined
							? Number(updatesById[id].first)
							: Number(reg.first) || 0;
					const second =
						updatesById[id].second !== undefined
							? Number(updatesById[id].second)
							: Number(reg.second) || 0;
					updatesById[id].total = first + second;
					updatesById[id].first = first;
					updatesById[id].second = second;
				}
			}

			const updateIds = Object.keys(updatesById);
			for (let i = 0; i < updateIds.length; i += chunkSize) {
				chunks.push(updateIds.slice(i, i + chunkSize));
			}

			for (const chunk of chunks) {
				const subBatch = writeBatch(db);
				for (const id of chunk) {
					const ref = offlineDocRef(year, id);
					subBatch.update(ref, updatesById[id]);
				}
				await subBatch.commit();
			}

			alert('Result uploaded successfully!');
			close();
		} catch (error) {
			console.error('Error updating DB:', error);
			alert('Error updating database.');
		} finally {
			processing = false;
		}
	}
</script>

{#if show}
	<div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
		<div class="bg-white rounded-lg p-6 w-[800px] max-h-[90vh] overflow-y-auto shadow-xl">
			<h3 class="text-xl font-bold mb-4">Upload Result</h3>

			{#if previewData.length === 0 && missingRolls.length === 0}
				<div class="space-y-4">
					<div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
						<div>
							<label for="result-class" class="block text-sm font-medium mb-1">Class</label>
							<select
								id="result-class"
								bind:value={selectedClass}
								class="w-full p-2 border border-gray-300 rounded-md"
							>
								<option value="">Select class</option>
								{#each classOptions as c}
									<option value={c}>{c}</option>
								{/each}
							</select>
						</div>
						<div>
							<label for="result-exam" class="block text-sm font-medium mb-1">Exam</label>
							<select
								id="result-exam"
								bind:value={selectedExam}
								class="w-full p-2 border border-gray-300 rounded-md"
							>
								<option value="">Select exam</option>
								{#each examOptions as e}
									<option value={e.value}>{e.label}</option>
								{/each}
							</select>
						</div>
					</div>

					<!-- Expected Excel format -->
					<div class="bg-gray-50 border border-gray-200 rounded-md p-4 text-sm text-gray-700">
						<h4 class="font-semibold text-gray-800 mb-2">Expected Excel format</h4>
						<ul class="list-disc pl-5 space-y-1 mb-3">
							<li>One <strong>.xlsx</strong> file per class and exam; any file name is fine.</li>
							<li>Only the first sheet is read.</li>
							<li>
								<strong>Row 1</strong> must hold the column headers. Every row below it is one student.
							</li>
							<li>
								It needs a <strong>Roll</strong> column (the student's admit card roll) and a
								<strong>Mark</strong> column (a number). Other columns are ignored.
							</li>
							<li>Rolls must belong to the class selected above, or they show up as missing.</li>
						</ul>
						<div class="overflow-x-auto">
							<table class="text-xs border border-gray-300 bg-white">
								<thead>
									<tr class="bg-gray-100 text-gray-500">
										<th class="border border-gray-300 px-2 py-1 w-8"></th>
										<th class="border border-gray-300 px-3 py-1">A</th>
										<th class="border border-gray-300 px-3 py-1">B</th>
										<th class="border border-gray-300 px-3 py-1">C</th>
									</tr>
								</thead>
								<tbody>
									<tr class="font-semibold">
										<td class="border border-gray-300 px-2 py-1 text-gray-500 bg-gray-100">1</td>
										<td class="border border-gray-300 px-3 py-1">Roll</td>
										<td class="border border-gray-300 px-3 py-1">Name</td>
										<td class="border border-gray-300 px-3 py-1">Mark</td>
									</tr>
									<tr>
										<td class="border border-gray-300 px-2 py-1 text-gray-500 bg-gray-100">2</td>
										<td class="border border-gray-300 px-3 py-1">40123</td>
										<td class="border border-gray-300 px-3 py-1 text-gray-400">(optional)</td>
										<td class="border border-gray-300 px-3 py-1">78</td>
									</tr>
									<tr>
										<td class="border border-gray-300 px-2 py-1 text-gray-500 bg-gray-100">3</td>
										<td class="border border-gray-300 px-3 py-1">40124</td>
										<td class="border border-gray-300 px-3 py-1 text-gray-400">(optional)</td>
										<td class="border border-gray-300 px-3 py-1">65</td>
									</tr>
								</tbody>
							</table>
						</div>
						<p class="mt-2 text-xs text-gray-500">
							The header names don't have to match exactly: you pick the Roll and Mark columns after
							choosing the file.
						</p>
					</div>

					<div>
						<label class="block text-sm font-medium mb-1">
							Select File
							<input
								type="file"
								accept=".xlsx"
								bind:this={fileInput}
								on:change={handleFileChange}
								class="w-full p-2 border border-gray-300 rounded-md mt-1"
							/>
						</label>
					</div>

					{#if headers.length > 0}
						<div class="grid grid-cols-2 gap-4">
							<div>
								<label for="result-roll-col" class="block text-sm font-medium mb-1">Roll Column</label>
								<select id="result-roll-col" bind:value={selectedRollCol} class="w-full p-2 border rounded">
									<option value="">Select</option>
									{#each headers as header}
										<option value={header}>{header}</option>
									{/each}
								</select>
							</div>
							<div>
								<label for="result-mark-col" class="block text-sm font-medium mb-1">Mark Column</label>
								<select id="result-mark-col" bind:value={selectedMarkCol} class="w-full p-2 border rounded">
									<option value="">Select</option>
									{#each headers as header}
										<option value={header}>{header}</option>
									{/each}
								</select>
							</div>
						</div>
					{/if}

					<div class="flex space-x-2 justify-end mt-6">
						<button
							on:click={close}
							class="px-4 py-2 bg-gray-300 text-gray-700 rounded-md hover:bg-gray-400 transition-colors"
						>
							Cancel
						</button>
						<button
							on:click={handlePreview}
							disabled={!canPreview}
							class="px-4 py-2 bg-primary-800 text-white rounded-md hover:bg-primary-900 transition-colors disabled:bg-gray-400"
						>
							{parsing ? 'Parsing...' : 'Preview'}
						</button>
					</div>
				</div>
			{:else}
				<!-- Preview Section -->
				<div class="space-y-4">
					<div class="flex gap-4">
						<div class="flex-1 bg-green-50 p-4 rounded border border-green-200">
							<h4 class="font-bold text-green-800">Ready to Update: {previewData.length}</h4>
							<p class="text-sm text-green-700">Class {selectedClass} · {examLabel}</p>
							<p class="text-sm text-green-700">Records matched and marked for update.</p>
						</div>
						<div class="flex-1 bg-red-50 p-4 rounded border border-red-200">
							<h4 class="font-bold text-red-800">Missing Rolls: {missingRolls.length}</h4>
							<p class="text-sm text-red-700">Rolls in Excel not found in Database.</p>
						</div>
					</div>

					{#if missingRolls.length > 0}
						<div class="mt-4">
							<h5 class="font-bold mb-2">Missing Rolls Details</h5>
							<div class="max-h-40 overflow-y-auto border rounded bg-gray-50 p-2 text-sm">
								<table class="w-full text-left">
									<thead>
										<tr>
											<th>File</th>
											<th>Roll</th>
											<th>Expected Class</th>
										</tr>
									</thead>
									<tbody>
										{#each missingRolls as item}
											<tr class="border-t border-gray-200">
												<td>{item.file}</td>
												<td>{item.roll}</td>
												<td>{item.class}</td>
											</tr>
										{/each}
									</tbody>
								</table>
							</div>
						</div>
					{/if}

					<div class="flex space-x-2 justify-end mt-6">
						<button
							on:click={() => {
								previewData = [];
								missingRolls = [];
							}}
							class="px-4 py-2 bg-gray-300 text-gray-700 rounded-md hover:bg-gray-400 transition-colors"
						>
							Back
						</button>
						<button
							on:click={handleUpload}
							disabled={processing || previewData.length === 0}
							class="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 transition-colors disabled:bg-gray-400"
						>
							{processing ? 'Updating...' : 'Confirm Update'}
						</button>
					</div>
				</div>
			{/if}
		</div>
	</div>
{/if}
