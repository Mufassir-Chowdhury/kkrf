// publishedResults.js
// The public results page reads a snapshot, not the live offline registrations:
// admins grade students on /admin/result, then press "Publish" to copy the
// graded rolls here. A separate `visible` flag decides whether the public page
// shows that snapshot or a "results will be published soon" notice.
//
// Stored at settings/results-{year}, which anyone may read and only signed-in
// admins may write (see firestore.rules).
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';

export const RESULT_CATEGORIES = ['talentpool', 'general', 'special'];

function resultsDocRef(year) {
	if (!year) throw new Error('publishedResults: year is required');
	return doc(db, 'settings', `results-${year}`);
}

/** Returns { items, visible, publishedAt, count } or null if never published. */
export async function getPublishedResults(year) {
	const snap = await getDoc(resultsDocRef(year));
	return snap.exists() ? snap.data() : null;
}

/** Snapshot every graded registration as { roll, class, category }. */
export async function publishResults(year, registrations, { visible = true } = {}) {
	const items = registrations
		.filter((r) => r.grade && RESULT_CATEGORIES.includes(r.grade) && r.roll)
		.map((r) => ({ roll: String(r.roll), class: r.class || '', category: r.grade }))
		.sort((a, b) => Number(a.roll) - Number(b.roll));

	await setDoc(resultsDocRef(year), {
		items,
		count: items.length,
		visible,
		publishedAt: serverTimestamp()
	});
	return items.length;
}

export async function setResultsVisible(year, visible) {
	await setDoc(resultsDocRef(year), { visible }, { merge: true });
}
