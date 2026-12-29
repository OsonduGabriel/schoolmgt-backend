import express from "express"
import authRoutes from "./authRoute.js"
import studentRoutes from "./studentRoute.js";
import attendanceRoutes from "./attendanceRoute.js"
import subjectRoutes from "./subjectRoute.js"
import resultRoutes from "./resultRoute.js"
import teacherRoutes from "./teacherRoute.js"
import classRoutes from "./classRoute.js"
import userRoutes from "./userRoute.js"
import superRoutes from "./superRoute.js"
import assignmentRoutes from "./assignmentRoute.js"
import gradingRoutes from "./gradingRoute.js"
import classSubjectRoutes from "./classSubjectRoute.js"
import markRoutes from "./markRoute.js"
import reportDataRoutes from "./reportDataRoute.js"
import termDetailRoutes from "./termDetailRoute.js"
import templateRoutes from "./templateRoute.js"
import assetRoutes from "./assetRoute.js"
import conductRoutes from "./conductRoute.js"
import analysisRoutes from "./analysisRoute.js"
import promotionRoutes from "./promotionRoute.js"
import schoolProfileRoutes from "./schoolProfileRoute.js"

const route = express.Router()

route.use("/auth", authRoutes)
route.use("/students", studentRoutes);
route.use("/attendance", attendanceRoutes)
route.use("/subjects", subjectRoutes)
route.use("/results", resultRoutes)
route.use("/teachers", teacherRoutes)
route.use("/classes", classSubjectRoutes)
route.use("/classes", classRoutes)
route.use("/users", userRoutes)
route.use("/super", superRoutes)
route.use("/assignments", assignmentRoutes)
route.use("/grading", gradingRoutes)
route.use("/marks", markRoutes)
route.use("/report-data", reportDataRoutes)
route.use("/term-details", termDetailRoutes)
route.use("/templates", templateRoutes)
route.use("/assets", assetRoutes)
route.use("/conduct", conductRoutes)
route.use("/analysis", analysisRoutes)
route.use("/promotions", promotionRoutes)
route.use("/school", schoolProfileRoutes)

export default route