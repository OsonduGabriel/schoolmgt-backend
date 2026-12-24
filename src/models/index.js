import User from "./userModel.js";
import Teacher from "./teacherModel.js";
import Student from "./studentModel.js";
import SchoolClass from "./classModel.js";
import Subject from "./subjectModel.js";
import Attendance from "./attendanceModel.js";
import Result from "./resultModel.js";
import School from "./schoolModel.js";
import TeachingAssignment from "./teachingAssignmentModel.js";
import ReportRemark from "./reportRemarkModel.js";
import GradingScheme from "./gradingSchemeModel.js";
import Assessment from "./assessmentModel.js";
import ClassSubject from "./classSubjectModel.js";
import Mark from "./markModel.js";
import TermDetail from "./termDetailModel.js";
import SchoolAsset from "./schoolAssetModel.js";
import ReportTemplate from "./reportTemplateModel.js";
import StudentConduct from "./studentConductModel.js";
import ClassHistory from "./classHistoryModel.js";


// school - everything else 1:N
// Every record below belongs to exactly one school. Deleting a school removes
// all of its data (the super admin delete flow guards this).
for (const Model of [User, Teacher, Student, SchoolClass, Subject, Attendance, Result, TeachingAssignment, ReportRemark, GradingScheme, Assessment, ClassSubject, Mark, TermDetail, SchoolAsset, ReportTemplate, StudentConduct, ClassHistory]) {
  School.hasMany(Model, { foreignKey: "schoolId", onDelete: "CASCADE" });
  Model.belongsTo(School, { foreignKey: "schoolId" });
}


// user - teacher relationship 1:1
// One User account belongs to one Teacher
User.hasOne(Teacher, {
  foreignKey: "userId",
  onDelete: "CASCADE",
});

Teacher.belongsTo(User, {
  foreignKey: "userId",
});


// user - student 1:1
// One User account (role "student") belongs to one Student record
User.hasOne(Student, {
  foreignKey: "userId",
  onDelete: "SET NULL",
});

Student.belongsTo(User, {
  foreignKey: "userId",
});


//class - student 1:N
// One Class has many Students
SchoolClass.hasMany(Student, {
  foreignKey: "classId",
});

Student.belongsTo(SchoolClass, {
  foreignKey: "classId",
});


//teacher - subject 1:N
// One Teacher teaches many Subjects
Teacher.hasMany(Subject, {
  foreignKey: "teacherId"
});

Subject.belongsTo(Teacher, {
  foreignKey: "teacherId"
});

//teacher - class 1:N
//one teacher teaches many classes
Teacher.hasMany(SchoolClass, {
    foreignKey: "teacherId",
  });

SchoolClass.belongsTo(Teacher, {
    foreignKey: "teacherId",
  });


// teacher - subject - class (teaching assignments) N:N through one table
// A teacher teaches many subjects in many classes. Deleting the teacher, the
// subject or the class removes the assignments that point to it.
Teacher.hasMany(TeachingAssignment, { foreignKey: "teacherId", as: "assignments", onDelete: "CASCADE" });
TeachingAssignment.belongsTo(Teacher, { foreignKey: "teacherId", as: "teacher" });

Subject.hasMany(TeachingAssignment, { foreignKey: "subjectId", as: "assignments", onDelete: "CASCADE" });
TeachingAssignment.belongsTo(Subject, { foreignKey: "subjectId", as: "subject" });

SchoolClass.hasMany(TeachingAssignment, { foreignKey: "classId", as: "assignments", onDelete: "CASCADE" });
TeachingAssignment.belongsTo(SchoolClass, { foreignKey: "classId", as: "class" });


//student - attendance taken 1:N
// One Student has many Attendance records
Student.hasMany(Attendance, {
  foreignKey: "studentId",
});

Attendance.belongsTo(Student, {
  foreignKey: "studentId",
});


//student - results 1:N
// One Student has many Results
Student.hasMany(Result, {
  foreignKey: "studentId",
});

Result.belongsTo(Student, {
  foreignKey: "studentId",
});


//subject - result 1:N
// One Subject has many Results
Subject.hasMany(Result, {
  foreignKey: "subjectId",
});

Result.belongsTo(Subject, {
  foreignKey: "subjectId",
});


// student - report remarks 1:N (one per term and session); removed with the student
Student.hasMany(ReportRemark, { foreignKey: "studentId", onDelete: "CASCADE" });
ReportRemark.belongsTo(Student, { foreignKey: "studentId" });


// class master: at most one teacher per class; deleting the teacher leaves the class without one
Teacher.hasMany(SchoolClass, { foreignKey: "classMasterId", as: "masterOf", onDelete: "SET NULL" });
SchoolClass.belongsTo(Teacher, { foreignKey: "classMasterId", as: "classMaster", onDelete: "SET NULL" });

// discipline and attendance on the report card (one per term and session); removed with the student
Student.hasMany(StudentConduct, { foreignKey: "studentId", onDelete: "CASCADE" });
StudentConduct.belongsTo(Student, { foreignKey: "studentId" });


// past school years of a student; removed with the student
Student.hasMany(ClassHistory, { foreignKey: "studentId", onDelete: "CASCADE" });
ClassHistory.belongsTo(Student, { foreignKey: "studentId" });

// grading scheme - assessments (SEQ1, SEQ2 ...); removed with the scheme
GradingScheme.hasMany(Assessment, { foreignKey: "schemeId", as: "assessments", onDelete: "CASCADE" });
Assessment.belongsTo(GradingScheme, { foreignKey: "schemeId", as: "scheme" });

// class - subject (coefficient and group of a subject in one class); removed with either side
SchoolClass.hasMany(ClassSubject, { foreignKey: "classId", as: "classSubjects", onDelete: "CASCADE" });
ClassSubject.belongsTo(SchoolClass, { foreignKey: "classId", as: "class" });
Subject.hasMany(ClassSubject, { foreignKey: "subjectId", as: "classSubjects", onDelete: "CASCADE" });
ClassSubject.belongsTo(Subject, { foreignKey: "subjectId", as: "subject" });

// marks: removed with the student, the subject or the assessment they belong to
Student.hasMany(Mark, { foreignKey: "studentId", onDelete: "CASCADE" });
Mark.belongsTo(Student, { foreignKey: "studentId" });
Subject.hasMany(Mark, { foreignKey: "subjectId", onDelete: "CASCADE" });
Mark.belongsTo(Subject, { foreignKey: "subjectId" });
Assessment.hasMany(Mark, { foreignKey: "assessmentId", onDelete: "CASCADE" });
Mark.belongsTo(Assessment, { foreignKey: "assessmentId", as: "assessment" });


// template - pictures that came with it; removed with the template
ReportTemplate.hasMany(SchoolAsset, { foreignKey: "templateId", as: "assets", onDelete: "CASCADE", constraints: false });

export {
  School,
  User,
  Teacher,
  Student,
  SchoolClass,
  Subject,
  Attendance,
  Result,
  TeachingAssignment,
  ReportRemark,
  GradingScheme,
  Assessment,
  ClassSubject,
  Mark,
  TermDetail,
  SchoolAsset,
  ReportTemplate,
  StudentConduct,
  ClassHistory,
};