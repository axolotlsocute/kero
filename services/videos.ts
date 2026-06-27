import { collection, getDocs, orderBy, query } from "firebase/firestore";
import { db } from "./firebase";

export type Video = {
  id: string;
  title: string;
  subject: string;
  videoUrl: string;
  order: number;
};

// sample data for testing until firestore is populated
const sampleVideos: Video[] = [
  { id: "local_1", title: "Pi Explained", subject: "Math · Geometry", videoUrl: "", order: 0 },
  { id: "local_2", title: "Algebra Basics", subject: "Math · Algebra", videoUrl: "", order: 1 },
  { id: "local_3", title: "Newton's Laws", subject: "Physics · Mechanics", videoUrl: "", order: 2 },
  { id: "local_4", title: "Cell Biology", subject: "Biology · Cells", videoUrl: "", order: 3 },
  { id: "local_5", title: "Chemical Bonds", subject: "Chemistry · Bonding", videoUrl: "", order: 4 },
];

export async function fetchVideos() {
  try {
    const q = query(collection(db, "videos"), orderBy("order"));
    const snap = await getDocs(q);
    if (snap.empty) return sampleVideos;
    return snap.docs.map((doc) => ({ id: doc.id, ...doc.data() })) as Video[];
  } catch {
    return sampleVideos;
  }
}
