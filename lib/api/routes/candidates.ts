import "server-only";

export const CANDIDATE_SELECT =
  "id,election_id,position_id,student_id,house_id,photo_path,symbol_label,symbol_path,introduction,achievements,manifesto,status,created_at," +
  "students(student_code,full_name,classes(name),sections(name)),houses(name,color_hex),election_positions(name,requires_house)";
